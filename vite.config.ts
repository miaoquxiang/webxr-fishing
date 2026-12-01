import { defineConfig } from 'vite';
export default defineConfig(({ mode }) => ({
  build: { rolldownOptions: { input: mode === 'cdn' ? { game:'index.html' } : { game:'index.html', artReview:'art-review.html', artCandidates:'art-candidates.html' }, output: { codeSplitting: { groups: [
    { name: 'three-foundation', test: /node_modules[\\/]three[\\/]build[\\/]three\.core/, priority: 30 },
    { name: 'three-renderer', test: /node_modules[\\/]three[\\/]build[\\/]three\.module/, priority: 20 },
    { name: 'three-core', test: /node_modules[\\/]three/, priority: 10 },
  ] } } } },
}));
