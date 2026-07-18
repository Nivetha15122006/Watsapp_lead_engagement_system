import http from 'k6/http';
import { sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 50 },
    { duration: '1m', target: 100 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<5000'],
  },
};

const prompts = [
  "Hi, can you suggest courses for an AI and ML beginner?",
  "What is the duration of the Python Programming course?",
  "Do you provide placement assistance or mock interviews?",
  "Are classes held online or offline?",
  "I am willing to take the course and enroll immediately!"
];

export default function () {
  const randomId = Math.floor(Math.random() * 1000000);
  const sender = `fake_user_${randomId}`;
  const message = prompts[Math.floor(Math.random() * prompts.length)];

  const url = 'http://localhost:3099/api/whatsapp/webhook';
  const payload = JSON.stringify({ sender, message });
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  };

  http.post(url, payload, params);

  // Think time: sleep between 2 and 5 seconds
  const sleepTime = Math.random() * 3 + 2;
  sleep(sleepTime);
}
