const SUBJECTS = [
  "We missed you today, {name}!",
  "Let's get back on track, {name}!",
  "Your next workout is waiting, {name}!",
  "Don't let today's miss slow you down, {name}!",
  "Come back stronger, {name}!",
];

const LINES = [
  "Every rep counts — come back stronger tomorrow!",
  "Consistency beats intensity. We're waiting for you at the club!",
  "One missed day won't define your journey. Let's get back on track!",
  "Your fitness journey is built one workout at a time. See you at the next session!",
  "Don't break the streak! A strong comeback is the best comeback.",
  "Small steps every day lead to big results. Come train with us tomorrow!",
  "Your future self will thank you. Let's level up together!",
  "Champions show up even when they don't feel like it. See you at the club!",
  "Progress is built on showing up. We'd love to see you at the next batch!",
  "You've got this! One great session can change your whole week.",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getRandomAbsentMotivation(name: string, date?: string): { subject: string; text: string; html: string; whatsapp: string } {
  const safeName = (name || "there").trim() || "there";
  const subject = pick(SUBJECTS).replace(/\{name\}/g, safeName);
  const line = pick(LINES);
  const dateLine = date ? ` (${date})` : "";
  const whatsapp = `Hi ${safeName}! 👋 You were missed at Wani's Club Level Up${dateLine}. ${line} 💪 See you at the next session!`;
  const text = `Hi ${safeName},\n\nYou were missed at Wani's Club Level Up${dateLine}.\n\n${line}\n\nCome back and keep moving toward your goals — we're here to support you!\n\nTrain • Grow • Thrive\nWani's Club Level Up, Nashik`;
  const html = `<div style="font-family:Arial,sans-serif;background:#0a0a0a;padding:24px"><div style="max-width:560px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden"><div style="padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700">Wani's Club Level Up</div><div style="padding:22px;color:#e4e4e7"><h2 style="margin:0 0 10px 0;color:#fff;font-size:20px">Hi ${safeName}, we missed you!</h2><p style="margin:0 0 10px 0;line-height:1.6">You were missed at the club${dateLine}. ${line}</p><p style="margin:0 0 10px 0;line-height:1.6">Come back and keep moving toward your goals — our team is here to support you every step of the way.</p><p style="margin:0;color:#a1a1aa;font-size:12px">Train • Grow • Thrive — Wani's Club Level Up, Nashik</p></div></div></div>`;
  return { subject, text, html, whatsapp };
}

export function getRandomNurtureMotivation(name: string): { subject: string; text: string; html: string; whatsapp: string } {
  const safeName = (name || "there").trim() || "there";
  const subject = pick([
    "We'd love to see you back, {name}!",
    "Ready to restart your fitness journey, {name}?",
    "Your fitness goals are still waiting, {name}!",
    "Let's level up again, {name}!",
  ]).replace(/\{name\}/g, safeName);
  const line = pick(LINES);
  const whatsapp = `Hi ${safeName}! 👋 We'd love to see you back at Wani's Club Level Up. ${line} 💪 Ready to start again? Reply to us and we'll help you get back on track!`;
  const text = `Hi ${safeName},\n\nWe'd love to see you back at Wani's Club Level Up!\n\n${line}\n\nWhether you're returning after a break or restarting your routine, our team is ready to help you get back on track.\n\nTrain • Grow • Thrive\nWani's Club Level Up, Nashik`;
  const html = `<div style="font-family:Arial,sans-serif;background:#0a0a0a;padding:24px"><div style="max-width:560px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden"><div style="padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700">Wani's Club Level Up</div><div style="padding:22px;color:#e4e4e7"><h2 style="margin:0 0 10px 0;color:#fff;font-size:20px">Hi ${safeName}, come back stronger!</h2><p style="margin:0 0 10px 0;line-height:1.6">${line}</p><p style="margin:0 0 10px 0;line-height:1.6">Whether you're returning after a break or restarting your routine, our team is ready to help you get back on track.</p><p style="margin:0;color:#a1a1aa;font-size:12px">Train • Grow • Thrive — Wani's Club Level Up, Nashik</p></div></div></div>`;
  return { subject, text, html, whatsapp };
}
