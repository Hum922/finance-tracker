import { useEffect } from 'react';
import { api } from '../api.js';

const timeInNairobi = (date) => Object.fromEntries(
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map(({ type, value }) => [type, value])
);

export default function ReminderNotifications({ userId }) {
  useEffect(() => {
    let checking = false;
    let reminderTime = '09:00';
    const checkReminders = async () => {
      if (checking || !('Notification' in window) || Notification.permission !== 'granted') return;
      const clock = timeInNairobi(new Date());
      const currentTime = `${clock.hour}:${clock.minute}`;
      checking = true;
      const today = `${clock.year}-${clock.month}-${clock.day}`;
      try {
        const [loans, savings] = await Promise.all([api.get('/loans'), api.get('/savings')]);
        const due = [
          ...loans.filter((item) => item.due_date && String(item.due_date).slice(0, 10) === today && Number(item.balance) > 0 && String(item.reminder_time || reminderTime).slice(0, 5) === currentTime)
            .map((item) => ({ kind: 'loan', id: item.id, title: 'Loan payment due', name: item.name })),
          ...savings.filter((item) => item.target_date && String(item.target_date).slice(0, 10) === today && String(item.reminder_time || reminderTime).slice(0, 5) === currentTime)
            .map((item) => ({ kind: 'savings', id: item.id, title: 'Savings goal date', name: item.name })),
        ];
        due.forEach((item) => {
          const key = `elyon-reminder:${userId}:${today}:${item.kind}:${item.id}`;
          if (localStorage.getItem(key)) return;
          new Notification(item.title, {
            body: `${item.name} is scheduled for today. Open Elyon 360 to review it.`,
            tag: key,
          });
          localStorage.setItem(key, 'sent');
        });
      } catch {
        // A later minute check retries if the app is still open.
      } finally { checking = false; }
    };
    api.get('/settings/reminders').then(({ reminderTime: savedTime }) => {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(savedTime)) reminderTime = savedTime;
    }).catch(() => {});
    const onReminderTimeChanged = (event) => {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(event.detail || '')) reminderTime = event.detail;
    };
    window.addEventListener('elyon-reminder-time-changed', onReminderTimeChanged);
    checkReminders();
    const timer = window.setInterval(checkReminders, 30_000);
    const onFocus = () => checkReminders();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('elyon-reminder-time-changed', onReminderTimeChanged);
    };
  }, [userId]);

  return null;
}
