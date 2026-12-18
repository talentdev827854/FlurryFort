import { context, requestExpandedMode } from '@devvit/web/client';

const startButton = document.getElementById('start-button');
const description = document.getElementById('description');

startButton?.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

if (description && context?.username) {
  description.textContent = `u/${context.username}, survive 10 rounds to light up the Christmas Tree!`;
}
