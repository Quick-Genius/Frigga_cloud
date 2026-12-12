import { runDaily } from '../services/jobService.js';

export async function triggerDailyJob(_req, res) {
  const result = await runDaily();
  res.status(200).json(result);
}
