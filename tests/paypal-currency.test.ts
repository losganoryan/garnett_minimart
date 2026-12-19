import { readFileSync } from "fs";
import { join } from "path";
import { paypal } from "../lib/paypal";

// No real PayPal calls: fetch is replaced and the request is inspected
const sentAmount = async (price: number) => {
  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    void init;
    const body = url.includes("oauth2")
      ? { access_token: "test" }
      : { id: "PAYPAL-1", status: "CREATED" };
    return { ok: true, json: async () => body } as Response;
  });
  global.fetch = fetchMock as unknown as typeof fetch;

  await paypal.createOrder(price);

  const orderCall = fetchMock.mock.calls.find(([url]) =>
    url.endsWith("/v2/checkout/orders")
  );
  return JSON.parse(orderCall![1]!.body as string).purchase_units[0].amount;
};

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

test("charges in pesos, not dollars", async () => {
  expect((await sentAmount(540)).currency_code).toBe("PHP");
});

test.each([
  [540, "540.00"],
  [540.5, "540.50"],
  [1234.56, "1234.56"],
])("sends %p as the string %p", async (price, expected) => {
  expect((await sentAmount(price)).value).toBe(expected);
});

test("the PayPal button is loaded with the store currency", () => {
  const page = readFileSync(
    join(__dirname, "../app/(root)/order/[id]/order-details-table.tsx"),
    "utf8"
  );
  expect(page).toMatch(/currency:\s*CURRENCY/);
});
