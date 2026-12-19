/* Checks that customers cannot use admin actions or reach other people's orders.
   Everything outside the actions is faked, so no database or keys are needed. */
const db = {
  user: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  order: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    aggregate: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  product: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  cart: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(),
};
const auth = jest.fn();
const paypal = { createOrder: jest.fn(), capturePayment: jest.fn() };

jest.mock("@/db/prisma", () => ({ prisma: db }));
jest.mock("@/auth", () => ({ auth, signIn: jest.fn(), signOut: jest.fn() }));
jest.mock("@/email", () => ({ sendPurchaseReceipt: jest.fn() }));
jest.mock("@/sms", () => ({ sendSMSPurchaseReceipt: jest.fn() }));
jest.mock("../lib/paypal", () => ({ paypal }));
// These two ship in a format jest cannot load, and the checks do not need them
jest.mock("query-string", () => ({}));
jest.mock("bcrypt-ts-edge", () => ({ hashSync: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "cart-session" }) }),
}));

import * as orders from "../lib/actions/order.actions";
import * as products from "../lib/actions/product.actions";
import * as users from "../lib/actions/user.action";
import { addItemToCart } from "../lib/actions/cart.actions";

const signInAs = (id: string | null, role = "user", tokenRole = role) => {
  auth.mockResolvedValue(id ? { user: { id, role: tokenRole } } : null);
  db.user.findUnique.mockResolvedValue(id ? { role } : null);
};

const writes = () => [
  db.$transaction,
  db.user.update,
  db.user.delete,
  db.order.update,
  db.order.delete,
  db.product.create,
  db.product.update,
  db.product.delete,
];

const aliceOrder = {
  id: "order-1",
  userId: "alice",
  isPaid: false,
  totalPrice: "280.00",
  paymentResult: { id: "PAYPAL-1" },
  orderitems: [] as unknown[],
};

const product = {
  id: "product-1",
  name: "Rice",
  slug: "rice",
  images: ["/rice.png"],
  price: "250.00",
  stock: 5,
};

beforeEach(() => {
  jest.resetAllMocks();
  db.order.findFirst.mockResolvedValue(aliceOrder);
});

const adminWrites: [string, () => Promise<{ success: boolean }>][] = [
  ["deleteOrder", () => orders.deleteOrder("order-1")],
  ["updateOrderToPaidCOD", () => orders.updateOrderToPaidCOD("order-1")],
  ["deliverOrder", () => orders.deliverOrder("order-1")],
  ["deleteProduct", () => products.deleteProduct("product-1")],
  ["createProduct", () => products.createProduct({} as never)],
  ["updateProduct", () => products.updateProduct({} as never)],
  ["deleteUser", () => users.deleteUser("alice")],
  [
    "updateUser",
    () => users.updateUser({ id: "bob", name: "Bob", email: "", role: "admin" }),
  ],
];

const adminReads: [string, () => Promise<unknown>][] = [
  ["getOrderSummary", () => orders.getOrderSummary()],
  ["getAllOrders", () => orders.getAllOrders({ page: 1, query: "" })],
  ["getAllUsers", () => users.getAllUsers({ page: 1, query: "" })],
];

describe.each([
  ["a signed-out visitor", () => signInAs(null)],
  ["a customer", () => signInAs("bob")],
  ["a removed admin with an old session", () => signInAs("bob", "user", "admin")],
])("%s", (_who, signIn) => {
  beforeEach(signIn);

  test.each(adminWrites)("cannot use %s", async (_name, run) => {
    expect(await run()).toEqual({ success: false, message: "Not authorized" });
    writes().forEach((write) => expect(write).not.toHaveBeenCalled());
  });

  test.each(adminReads)("cannot use %s", async (_name, run) => {
    await expect(run()).rejects.toThrow("Not authorized");
  });

  test("cannot see or pay for someone else's order", async () => {
    expect(await orders.getOrderById("order-1")).toBeNull();
    expect((await orders.createPayPalOrder("order-1")).success).toBe(false);
    expect(
      (await orders.approvePayPalOrder("order-1", { orderID: "PAYPAL-1" }))
        .success
    ).toBe(false);
    expect(paypal.createOrder).not.toHaveBeenCalled();
    expect(paypal.capturePayment).not.toHaveBeenCalled();
  });
});

test("an admin can delete an order and open any order", async () => {
  signInAs("boss", "admin");
  expect((await orders.deleteOrder("order-1")).success).toBe(true);
  expect(await orders.getOrderById("order-1")).toMatchObject({ id: "order-1" });
});

test("a customer can open their own order", async () => {
  signInAs("alice");
  expect(await orders.getOrderById("order-1")).toMatchObject({ id: "order-1" });
});

test("a different PayPal payment is refused before it is taken", async () => {
  signInAs("alice");
  const res = await orders.approvePayPalOrder("order-1", { orderID: "OTHER" });
  expect(res.success).toBe(false);
  expect(paypal.capturePayment).not.toHaveBeenCalled();
});

test("helpers the browser should not reach are not exported", () => {
  expect(orders).not.toHaveProperty("updateOrderToPaid");
  expect(users).not.toHaveProperty("getUserById");
});

test("the cart uses the store's price, not the browser's", async () => {
  signInAs("bob");
  db.cart.findFirst.mockResolvedValue(null);
  db.product.findFirst.mockResolvedValue(product);

  await addItemToCart({
    productId: "product-1",
    name: "Rice",
    slug: "rice",
    image: "/rice.png",
    qty: 1,
    price: "0.01",
  });

  const saved = db.cart.create.mock.calls[0][0].data;
  expect(saved.items[0].price).toBe("250.00");
  expect(saved.totalPrice).toBe("280.00");
});
