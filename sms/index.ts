import { Order } from "@/types";

export const sendSMSPurchaseReceipt = async ({ order }: { order: Order }) => {
  const apiKey = process.env.SEMAPHORE_API_KEY;
  if (!apiKey) {
    console.error("[Semaphore SMS Error]", "SEMAPHORE_API_KEY is not set");
    return { success: false, error: "SMS is not configured" };
  }

  const message = `Hi ${order.user.name}, your order ${order.id} is confirmed! 🎉 Please prepare ${order.totalPrice}`;

  const formData = new URLSearchParams();
  formData.append("apikey", apiKey);
  formData.append("number", order.user.contactNo);
  formData.append("message", message);

  try {
    const response = await fetch("https://semaphore.co/api/v4/messages", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString(),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to send message");
    }

    return { success: true, data };
  } catch (error: any) {
    console.error("[Semaphore SMS Error]", error.message);
    return { success: false, error: error.message || "Unknown error" };
  }
};
