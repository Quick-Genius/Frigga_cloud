import {
  exchangeClerkToken,
  getCurrentUser,
  loginUser,
  registerUser,
  sendTestNotificationEmail,
  updateCurrentUser,
} from '../services/authService.js';

export async function register(req, res) {
  const result = await registerUser(req.body);
  res.status(201).json(result);
}

export async function login(req, res) {
  const result = await loginUser(req.body);
  res.status(200).json(result);
}

export async function me(req, res) {
  const user = await getCurrentUser(req.user.id);
  res.status(200).json({ user });
}

export async function updateMe(req, res) {
  const user = await updateCurrentUser(req.user.id, req.body);
  res.status(200).json({ user });
}

export async function sendTestEmail(req, res) {
  const result = await sendTestNotificationEmail(req.user.id, req.body?.email);
  res.status(200).json(result);
}

export async function clerkExchange(req, res) {
  const result = await exchangeClerkToken(req.body.token);
  res.status(200).json(result);
}
