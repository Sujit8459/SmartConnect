// E2E encryption helpers (simple RSA-OAEP + AES-GCM per-message implementation)

const STORAGE = {
  IDENTITY_PRIVATE: 'sc_e2e_private_jwk',
  IDENTITY_PUBLIC_PEM: 'sc_e2e_public_pem',
};

const toBase64 = (arrayBuffer) => {
  const bytes = new Uint8Array(arrayBuffer);
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str);
};

const fromBase64 = (base64) => {
  const str = atob(base64);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i);
  return bytes.buffer;
};

const arrayBufferToPem = (buffer) => {
  const base64 = toBase64(buffer);
  const chunks = base64.match(/.{1,64}/g) || [];
  return ['-----BEGIN PUBLIC KEY-----', ...chunks, '-----END PUBLIC KEY-----'].join('\n');
};

const pemToArrayBuffer = (pem) => {
  const b64 = pem
    .replace('-----BEGIN PUBLIC KEY-----', '')
    .replace('-----END PUBLIC KEY-----', '')
    .replace(/\s+/g, '');
  return fromBase64(b64);
};

export async function generateIdentityKeyPair() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 4096,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );
  const publicKeyBuffer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeyPem = arrayBufferToPem(publicKeyBuffer);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);

  localStorage.setItem(STORAGE.IDENTITY_PRIVATE, JSON.stringify(privateKeyJwk));
  localStorage.setItem(STORAGE.IDENTITY_PUBLIC_PEM, publicKeyPem);

  return { publicKeyPem, privateKeyJwk };
}

export async function getIdentityKeyPair() {
  const storedPublic = localStorage.getItem(STORAGE.IDENTITY_PUBLIC_PEM);
  const storedPrivate = localStorage.getItem(STORAGE.IDENTITY_PRIVATE);
  if (!storedPublic || !storedPrivate) return null;

  try {
    const privateKeyJwk = JSON.parse(storedPrivate);
    return { publicKeyPem: storedPublic, privateKeyJwk };
  } catch (err) {
    localStorage.removeItem(STORAGE.IDENTITY_PUBLIC_PEM);
    localStorage.removeItem(STORAGE.IDENTITY_PRIVATE);
    return null;
  }
}

export async function getOrCreateIdentityKeyPair() {
  const existing = await getIdentityKeyPair();
  if (existing) return existing;
  return generateIdentityKeyPair();
}

async function importPublicKey(pem) {
  if (!pem || !pem.startsWith('-----BEGIN PUBLIC KEY-----')) return null;
  const buffer = pemToArrayBuffer(pem);
  return crypto.subtle.importKey(
    'spki',
    buffer,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['encrypt']
  );
}

async function importPrivateKey(jwk) {
  if (!jwk) return null;
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['decrypt']
  );
}

async function encryptWithAesGcm(key, plainText) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plainText)
  );
  return {
    content: toBase64(encrypted),
    iv: toBase64(iv),
  };
}

async function decryptWithAesGcm(key, contentBase64, ivBase64) {
  const iv = new Uint8Array(fromBase64(ivBase64));
  const encrypted = fromBase64(contentBase64);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    encrypted
  );
  return new TextDecoder().decode(decrypted);
}

async function rsaEncrypt(publicKeyPem, data) {
  const publicKey = await importPublicKey(publicKeyPem);
  if (!publicKey) throw new Error('No recipient public key');
  const cipher = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    data
  );
  return toBase64(cipher);
}

async function rsaDecrypt(privateKeyJwk, dataBase64) {
  const privateKey = await importPrivateKey(privateKeyJwk);
  const encrypted = fromBase64(dataBase64);
  const decrypted = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, encrypted);
  return decrypted;
}

export async function encryptTextForChat(plainText, chat, currentUserId) {
  if (!plainText || !chat) return null;

  const { publicKeyPem, privateKeyJwk } = await getOrCreateIdentityKeyPair();
  if (!publicKeyPem || !privateKeyJwk) return null;

  // Generate a per-message AES key
  const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);

  const { content, iv } = await encryptWithAesGcm(aesKey, plainText);

  const participants = chat.participants || [];
  const encryptedKeys = {};

  for (const participant of participants) {
    const participantId = (participant._id || participant).toString();
    if (!participant.publicKey) continue;
    try {
      const encryptedAesKey = await rsaEncrypt(participant.publicKey, rawAesKey);
      encryptedKeys[participantId] = encryptedAesKey;
    } catch {
      // skip participant without valid public key
    }
  }

  // Always include sender key so sender can decrypt later (device edge cases)
  if (!encryptedKeys[currentUserId]) {
    try {
      const encryptedOwn = await rsaEncrypt(publicKeyPem, rawAesKey);
      encryptedKeys[currentUserId] = encryptedOwn;
    } catch {
      // ignore
    }
  }

  return { content, iv, encryptedKeys };
}

export async function decryptIncomingText(message, chatId, currentUserId) {
  if (!message) return null;

  // Prefer key-exchange decryption chain.
  if (message.encryptedKeys && message.encryptedKeys[currentUserId]) {
    const identity = await getIdentityKeyPair();
    if (identity) {
      try {
        const rawAesKey = await rsaDecrypt(identity.privateKeyJwk, message.encryptedKeys[currentUserId]);
        const aesKey = await crypto.subtle.importKey('raw', rawAesKey, 'AES-GCM', false, ['decrypt']);
        return await decryptWithAesGcm(aesKey, message.content, message.iv);
      } catch {
        // proceed to fallback
      }
    }
  }

  // Fallback to chatId-derived AES key (existing legacy implementation)
  try {
    const key = await getOrDeriveLegacyKey(chatId);
    const ivBytes = new Uint8Array(fromBase64(message.iv || ''));
    const ciphertext = fromBase64(message.content || '');
    const uv = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, key, ciphertext);
    return new TextDecoder().decode(uv);
  } catch {
    return null;
  }
}

async function getOrDeriveLegacyKey(chatId) {
  const existing = localStorage.getItem(`sc_ck_${chatId}`);
  if (existing) {
    const raw = Uint8Array.from(atob(existing), c => c.charCodeAt(0));
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(chatId), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode(chatId + '_cs_salt'), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const exported = await crypto.subtle.exportKey('raw', key);
  localStorage.setItem(`sc_ck_${chatId}`, btoa(String.fromCharCode(...new Uint8Array(exported))));
  return key;
}
