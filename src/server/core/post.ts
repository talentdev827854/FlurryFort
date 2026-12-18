import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: 'FlurryFort: 10 rounds to light up the Christmas Tree!',
  });
};
