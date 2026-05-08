export interface Message {
  id: string;
  role: 'user' | 'bot';
  text: string;
  timestamp: Date;
  language: 'en' | 'ar';
  videoId?: string;
  videoTimestamp?: string;
}

export interface ChatSession {
  messages: Message[];
}
