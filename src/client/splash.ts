import { context, requestExpandedMode } from '@devvit/web/client';

const startButton = document.getElementById('start-button');
const description = document.getElementById('description');

startButton?.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

if (description && context?.username) {
  description.textContent = `u/${context.username}, the blue snowmen are coming. Protect the Crystal Tree!`;
}
