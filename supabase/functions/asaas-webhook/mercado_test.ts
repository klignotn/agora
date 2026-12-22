import { assertEquals } from "jsr:@std/assert@1.0.13";
import { diaDoCredito } from "./mercado.ts";

Deno.test("Pix fica disponível no dia; cartão, só quando o Asaas credita", () => {
  assertEquals(diaDoCredito({ billingType: "PIX" }, "2026-12-23"), "2026-12-23");
  assertEquals(diaDoCredito({ billingType: "CREDIT_CARD" }, "2026-12-23"), "2027-01-24");
  assertEquals(diaDoCredito({ billingType: "CREDIT_CARD", estimatedCreditDate: "2027-01-25" }, "2026-12-23"), "2027-01-25");
  assertEquals(diaDoCredito({ billingType: "CREDIT_CARD", creditDate: "2027-01-22", estimatedCreditDate: "2027-01-25" }, "2026-12-23"), "2027-01-22");
});
