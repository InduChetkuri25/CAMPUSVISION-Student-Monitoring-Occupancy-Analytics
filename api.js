export async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Campus": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const body = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      typeof body.detail === "string"
        ? body.detail
        : body.detail?.[0]?.msg || "Service unavailable",
    );
  return body;
}
