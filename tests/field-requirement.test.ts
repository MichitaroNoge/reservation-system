import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { FormField } from "../components/ui/form-field";
import { Label } from "../components/ui/label";
import { Input } from "../components/ui/input";

function label(markup: string, name: string) {
  const match = [...markup.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].find(item => item[1].replace(/<[^>]*>/g, "").trim().startsWith(name));
  assert.ok(match, `visible label for ${name}`);
  return match[0];
}
function requirement(markup: string, name: string, required: boolean) {
  const visible = label(markup, name);
  assert.ok(visible.includes(`data-field-requirement="${required ? "required" : "optional"}"`));
  const id = visible.match(/for="([^"]+)"/)?.[1];
  assert.ok(id);
  const input = [...markup.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].find(item => item[0].includes(`id="${id}"`))?.[0];
  assert.ok(input);
  assert.equal(input.includes('aria-required="true"'), required, "visual and assistive states must agree");
}

test("required/optional markers retain visible words, accessible association, values and existing validation behavior", () => {
  for (const required of [true, false]) {
    const markup = renderToStaticMarkup(createElement(FormField, { label: "氏名", required } as Parameters<typeof FormField>[0], createElement(Input, { defaultValue: "保持する名前", maxLength: 100 })));
    requirement(markup, "氏名", required);
    assert.match(markup, required ? />必須<\/span>/ : />（任意）<\/span>/);
    assert.match(markup, /value="保持する名前"/);
    assert.match(markup, /maxLength="100"/);
    assert.doesNotMatch(markup, / required=""/, "annotation must not introduce native browser validation");
  }
});

test("read-only values and filter labels can remain outside submission requirement indicators", () => {
  const markup = renderToStaticMarkup(createElement(FormField, { label: "予約番号", showRequirement: false } as Parameters<typeof FormField>[0], createElement(Input, { readOnly: true, value: "RSV-1001" })));
  assert.doesNotMatch(markup, /data-field-requirement/);
  assert.match(markup, /readOnly=""/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Label, null, "検索条件")), /data-field-requirement/);
});

