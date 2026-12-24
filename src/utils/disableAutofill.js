// Hospital computers are shared, so the browser should not suggest what someone
// typed earlier or fill in another person's login. This covers every form in the
// app, including ones that open later (modals, new pages).
//
// Browsers ignore "off" on password boxes; "new-password" is the value that stops
// them filling a saved one. A browser may still offer to save a login: only the
// browser's own settings can switch that off.

const FIELDS = "form, input, textarea, select";

const protectField = (field) => {
  const isPassword =
    field.type === "password" || field.getAttribute("autocomplete") === "new-password";
  const value = isPassword ? "new-password" : "off";
  if (field.getAttribute("autocomplete") !== value) field.setAttribute("autocomplete", value);
};

const protectWithin = (node) => {
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  if (node.matches(FIELDS)) protectField(node);
  node.querySelectorAll(FIELDS).forEach(protectField);
};

export const disableAutofill = (root = document.body) => {
  protectWithin(root);
  const observer = new MutationObserver((changes) => {
    changes.forEach((change) => change.addedNodes.forEach(protectWithin));
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
};

export default disableAutofill;
