import { lessonText } from './messages';

export const sampleLicense = lessonText('demoHistory', 'license');
export const sourceGreeting = lessonText('demoHistory', 'sourceGreeting');
export const previousSource = lessonText('demoHistory', 'sourceLine', { greeting: sourceGreeting });
export const currentSource = lessonText('demoHistory', 'sourceLine', { greeting: lessonText('demoHistory', 'sourceGreetingFull') });
