/** Older installs of the student app still ask for /pwa-icon/<size>; send them the college logo. */
const SIZES = new Set([180, 192, 512]);

export async function GET(req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  return Response.redirect(new URL(`/brand/icon-${size}.png`, req.url), 308);
}
