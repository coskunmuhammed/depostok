// Shared by the Node server and the Edge middleware, so it must stay free of Node-only imports.
// There is no fallback key: any key written in the repository lets anyone sign a session.
export function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  // CHANGE_ME is the placeholder in .env.example, as public as a built-in key.
  if (!secret || secret === 'CHANGE_ME') {
    throw new Error('JWT_SECRET tanımlı değil. .env dosyasında rastgele bir değer verin (npm run setup üretir).');
  }
  return new TextEncoder().encode(secret);
}
