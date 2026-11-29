import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1.0.13";
import { addDays, addMonths, firstName, formatBR, oneLine, safeEqual } from "./util.ts";

Deno.test("addMonths: fim de mês e ano bissexto", () => {
  assertEquals(addMonths("2026-01-31", 1), "2026-02-28");
  assertEquals(addMonths("2028-01-31", 1), "2028-02-29");
  assertEquals(addMonths("2026-11-29", 12), "2027-11-29");
  assertEquals(addMonths("2026-12-15", 1), "2027-01-15");
});

Deno.test("addDays: atravessa meses e anos", () => {
  assertEquals(addDays("2026-12-28", 7), "2027-01-04");
  assertEquals(addDays("2026-03-01", -1), "2026-02-28");
});

Deno.test("textos", () => {
  assertEquals(formatBR("2026-11-29"), "29/11/2026");
  assertEquals(firstName("  Ana Maria Souza"), "Ana");
  assertEquals(oneLine("linha 1\n\tlinha   2 "), "linha 1 linha 2");
});

Deno.test("safeEqual", () => {
  assert(safeEqual("token-123", "token-123"));
  assertFalse(safeEqual("token-123", "token-124"));
  assertFalse(safeEqual("token", "token-123"));
  assertFalse(safeEqual("", "x"));
});
