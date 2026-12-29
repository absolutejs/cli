// Static checks only. Never evaluate caller expressions or report option values.
const targets = [
  {
    name: "defineConfig",
    from: "@absolutejs/cli",
    fields: {
      "secrets.resolve": "function",
      "secrets.rotate": "function",
      "secrets.fingerprint": "function",
      "secretAdapter.fetch": "function",
      "secretAdapter.list": "function",
      "secretAdapter.put": "function",
    },
  },
];
function inspectCli(review, { absent, unknown }) {
  const { call, errors, pending } = review;
  const target = targets.find(
    (entry) => entry.name === call.name && entry.from === call.from,
  );
  for (const [key, kind] of Object.entries(target.fields)) {
    const field = call.argumentField?.(0, key);
    if (!field || field.literal === absent) {
      continue;
    }
    const { literal: value, callback } = field;
    if (value === unknown && callback === unknown) {
      pending.add(key);
      continue;
    }
    const valid = Array.isArray(kind)
      ? kind.includes(value)
      : kind === "function"
        ? callback === true
        : typeof value === kind;
    if (!valid) {
      errors.add(
        "Set " +
          key +
          " to " +
          (Array.isArray(kind) ? "one of " + kind.join(", ") : "a " + kind),
      );
      continue;
    }
  }
  if (call.objectLiteral?.("secrets"))
    for (const key of ["resolve", "rotate", "fingerprint"])
      review.callback("secrets." + key);
  if (call.objectLiteral?.("secretAdapter"))
    review.callback("secretAdapter.fetch");
}
export default {
  contract: 1,
  check(context) {
    if (!context.reviewSource)
      return [
        {
          id: "source",
          label: "cli diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspectCli);
  },
};
