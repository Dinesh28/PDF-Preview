export async function fingerprintArrayBuffer(input: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function fingerprintUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Unable to read PDF bytes: ${response.status} ${response.statusText}`);
  }
  return fingerprintArrayBuffer(await response.arrayBuffer());
}
