import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { Organization } from '../models/Organization';
import { User } from '../models/User';
import { RefreshToken } from '../models/RefreshToken';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

function signAccessToken(payload: {
  sub: string;
  email: string;
  name: string;
  role: string;
  organizationId: string;
}) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  } as jwt.SignOptions);
}

function signRefreshToken(userId: string) {
  return jwt.sign({ sub: userId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  } as jwt.SignOptions);
}

export async function register(data: {
  email: string;
  password: string;
  name: string;
  organizationName: string;
}) {
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) throw ApiError.conflict('Email already registered');

  const slug =
    data.organizationName.toLowerCase().replace(/\s+/g, '-') + '-' + uuidv4().slice(0, 8);

  const org = await Organization.create({ name: data.organizationName, slug });

  const passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);
  const user = await User.create({
    email: data.email,
    name: data.name,
    passwordHash,
    role: 'ADMIN',
    organizationId: org._id,
  });

  const { accessToken, refreshToken } = await issueTokens(
    user._id.toString(),
    user.email,
    user.name,
    user.role,
    user.organizationId.toString(),
  );

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function login(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !user.isActive) throw ApiError.unauthorized('Invalid credentials');

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw ApiError.unauthorized('Invalid credentials');

  const { accessToken, refreshToken } = await issueTokens(
    user._id.toString(),
    user.email,
    user.name,
    user.role,
    user.organizationId.toString(),
  );

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function refresh(token: string) {
  let payload: { sub: string };
  try {
    payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string };
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const stored = await RefreshToken.findOne({ token });
  if (!stored || stored.expiresAt < new Date()) {
    throw ApiError.unauthorized('Refresh token revoked or expired');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('User not found');

  await RefreshToken.deleteOne({ token });

  return issueTokens(
    user._id.toString(),
    user.email,
    user.name,
    user.role,
    user.organizationId.toString(),
  );
}

export async function logout(token: string) {
  await RefreshToken.deleteOne({ token });
}

async function issueTokens(
  userId: string,
  email: string,
  name: string,
  role: string,
  organizationId: string,
) {
  const accessToken = signAccessToken({ sub: userId, email, name, role, organizationId });
  const refreshToken = signRefreshToken(userId);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await RefreshToken.create({ token: refreshToken, userId, expiresAt });

  return { accessToken, refreshToken };
}

function sanitizeUser(user: {
  _id: { toString(): string };
  email: string;
  name: string;
  role: string;
  organizationId: { toString(): string };
}) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId.toString(),
  };
}
