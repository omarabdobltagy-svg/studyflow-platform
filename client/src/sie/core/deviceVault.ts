/**
 * The device vault: the only place a platform password lives.
 *
 * MEHWAR never sends a platform password to the server, and the server has no
 * column to keep one in. The password sits here, on the student's phone, and is
 * used for one thing: filling the platform's own sign-in page on this device,
 * on his own network.
 *
 * What that means plainly, because it is his data and he should know:
 * - It is kept in this browser's local storage for this site, not encrypted by
 *   us. Anyone with the unlocked phone and this browser profile can read it, the
 *   same way a browser's saved password works.
 * - Clearing site data, or removing the credential, removes it.
 * - The server can see that a credential exists and which platforms use it. It
 *   can never see the password or the full number.
 */

export interface DeviceCredential {
  identifier: string;
  secret: string;
  savedAt: string;
  /* Which account saved it. A platform password belongs to the student who
     typed it: a second account on the same phone must not inherit it just
     because the first one never signed out. */
  owner?: string | null;
}

/* The account this device is signed in as, read from the same key the auth
   layer writes (this module is called by the auth layer, so it does not import
   it). No account means a visitor, which is its own owner. */
function currentOwner(): string | null {
  try {
    const raw = localStorage.getItem("sie-last-viewer");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string | null };
    return parsed?.userId ?? null;
  } catch {
    return null;
  }
}

function belongsToThisAccount(credential: DeviceCredential | undefined): boolean {
  if (!credential) return false;
  return (credential.owner ?? null) === currentOwner();
}

const VAULT_KEY = "sie:device-vault:v1";

type Vault = Record<string, DeviceCredential>;

function readVault(): Vault {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Vault;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeVault(vault: Vault): void {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  } catch {
    /* storage blocked: the credential still works for this tab */
  }
}

export function saveDeviceCredential(credentialId: string, credential: { identifier: string; secret: string }): void {
  const vault = readVault();
  vault[credentialId] = {
    identifier: credential.identifier,
    secret: credential.secret,
    savedAt: new Date().toISOString(),
    owner: currentOwner(),
  };
  writeVault(vault);
}

export function getDeviceCredential(credentialId: string): DeviceCredential | null {
  const credential = readVault()[credentialId];
  /* Somebody else's password is not this account's to use, even on the same
     phone: it is returned as if it were never saved. */
  return belongsToThisAccount(credential) ? credential : null;
}

export function hasDeviceCredential(credentialId: string): boolean {
  return belongsToThisAccount(readVault()[credentialId]);
}

export function deleteDeviceCredential(credentialId: string): void {
  const vault = readVault();
  if (!(credentialId in vault)) return;
  delete vault[credentialId];
  writeVault(vault);
}

/** Removes every device credential; used on sign-out so a shared phone keeps nothing. */
export function clearDeviceVault(): void {
  try {
    localStorage.removeItem(VAULT_KEY);
  } catch {
    /* ignore storage error */
  }
}
