import { assertEquals } from "jsr:@std/assert@1.0.13";
import { EXTRA_MAX, lerExtra } from "./ritual.ts";

Deno.test("lerExtra: vazio é zero; só aceita reais com centavos, de 0 ao máximo", () => {
  for (const v of [undefined, null, "", 0]) assertEquals(lerExtra(v), 0);
  assertEquals(lerExtra(15), 15);
  assertEquals(lerExtra(19.9), 19.9);
  assertEquals(lerExtra(EXTRA_MAX), EXTRA_MAX);
  for (const v of [-1, EXTRA_MAX + 1, 1.005, NaN, Infinity, "50", {}]) assertEquals(lerExtra(v), null);
});
