import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { getJwtSecretKey } from '@/lib/jwt-secret';

export interface JWTPayloadData {
  userId: string;
  tenantId: string;
  email: string;
  name: string;
  roles: string[];
  permissions: string[];
  /** Lets the middleware send the person to the change-password page without a database read. */
  mustChangePassword?: boolean;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signJWTToken(payload: JWTPayloadData): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(getJwtSecretKey());
}

export async function verifyJWTToken(token: string): Promise<JWTPayloadData | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    return payload as unknown as JWTPayloadData;
  } catch (error) {
    return null;
  }
}
