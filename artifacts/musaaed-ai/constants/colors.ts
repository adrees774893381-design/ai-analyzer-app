const light = {
  text: '#10202b', tint: '#08767a',
  background: '#f6f3ee', foreground: '#10202b',
  card: '#ffffff', cardForeground: '#10202b',
  primary: '#08767a', primaryForeground: '#ffffff',
  secondary: '#e6efec', secondaryForeground: '#10202b',
  muted: '#ebe6de', mutedForeground: '#5d6b73',
  accent: '#a95f32', accentForeground: '#ffffff',
  destructive: '#b93a32', destructiveForeground: '#ffffff',
  border: '#ddd6cb', input: '#ddd6cb',
};
const dark: typeof light = {
  text: '#eef3f4', tint: '#35c7c4',
  background: '#0a131f', foreground: '#eef3f4',
  card: '#132131', cardForeground: '#eef3f4',
  primary: '#35c7c4', primaryForeground: '#06222a',
  secondary: '#1a2d3f', secondaryForeground: '#eef3f4',
  muted: '#172637', mutedForeground: '#93a6b3',
  accent: '#dc9763', accentForeground: '#241206',
  destructive: '#f07068', destructiveForeground: '#2a0806',
  border: '#233649', input: '#233649',
};
const colors = { light, dark, radius: 16 };
export default colors;
