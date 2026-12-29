// Never load a config or invoke its broker, target or deployer.
const targets = [{ from: "@absolutejs/cli", name: "defineConfig" }];
const envKey = (v) => typeof v === "string" && /^[A-Z_][A-Z0-9_]*$/.test(v);
const nonblank = (v) => typeof v === "string" && v.trim().length > 0;
function inspectCli(r, { absent, unknown }) {
  const { call, get, errors, pending, prod, warnings } = r;
  if (!r.object("$self")) return;
  if (get("secrets") !== absent)
    r.methods("secrets", "resolve", "rotate", "fingerprint");
  if (get("secretAdapter") !== absent && r.object("secretAdapter")) {
    r.callback("secretAdapter.fetch");
    for (const k of ["list", "put", "remove"])
      r.callback("secretAdapter." + k, true);
  }
  if (get("deployments") === absent) return;
  const stages = call.members("deployments", "list");
  if (!stages) {
    if (get("deployments") === unknown && !r.structured("deployments"))
      pending.add("deployments");
    else errors.add("Provide a deployments array");
    return;
  }
  const seen = new Set();
  function check(v, key, valid, optional = false) {
    if (v === unknown) pending.add(key);
    else if (!(optional && v === absent) && !valid(v))
      errors.add("Check deployment " + key);
  }
  for (const stage of stages) {
    const value = stage.literal;
    if (!stage.object("$self")) {
      if (value("$self") === unknown) pending.add("deployment");
      else errors.add("Supply a deployment object");
      continue;
    }
    const name = value("name");
    check(name, "name", nonblank);
    if (nonblank(name)) {
      if (seen.has(name))
        errors.add("Use unique stage names. Only the first match is selected");
      seen.add(name);
    }
    check(value("remotePath"), "remotePath", nonblank);
    check(stage.callback("target"), "target factory", (v) => v === true);
    check(
      stage.callback("deployer"),
      "deployer factory",
      (v) => v === true,
      true,
    );
    for (const key of ["owner", "reload", "mode"])
      check(value(key), key, nonblank, true);
    const mode = value("mode");
    if (
      prod &&
      typeof mode === "string" &&
      /^0?[0-7]{3}$/.test(mode) &&
      parseInt(mode, 8) & 0o077
    )
      warnings.add(
        "Review group or other access to the deployed environment file",
      );
    const keys = new Set();
    if (value("extras") !== absent) {
      const extras = stage.entries("extras");
      if (!extras) {
        if (value("extras") === unknown && !stage.items("extras"))
          pending.add("extras");
        else errors.add("Supply extras as a string map");
      }
      for (const field of extras ?? []) {
        check(field.name, "extras environment key", envKey);
        keys.add(field.name);
        check(
          field.literal("$self"),
          "extras value",
          (v) => typeof v === "string",
        );
      }
    }
    if (value("secretNames") === absent) continue;
    const names = stage.list("secretNames");
    if (!names) {
      if (value("secretNames") === unknown && !stage.object("secretNames"))
        pending.add("secretNames");
      else errors.add("Supply secretNames as a list");
      continue;
    }
    if (names.length && get("secrets") === absent)
      errors.add("Configure secrets to resolve secretNames");
    for (const key of names) {
      check(key, "secretNames environment key", envKey);
      if (!envKey(key)) continue;
      if (keys.has(key))
        errors.add(
          "Use each environment key once across extras and secretNames",
        );
      keys.add(key);
    }
  }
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
