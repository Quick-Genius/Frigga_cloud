import { getDashboardStats } from '../services/dashboardService.js';

export async function stats(req, res) {
  const data = await getDashboardStats(req.user);
  res.status(200).json(data);
}
