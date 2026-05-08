/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Mic, 
  Send, 
  Plus, 
  Share2, 
  Download, 
  MessageSquare, 
  Search, 
  X, 
  Menu,
  MoreVertical,
  Volume2,
  VolumeX,
  Languages,
  ArrowRight,
  Play
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import { chatWithProfessor, translateToEnglish } from './services/geminiService';
import { cn } from './lib/utils';
import { Message } from './types';

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([
    "What are the 5 Process Groups?",
    "Explain Critical Path Method",
    "إدارة الجودة في المشاريع"
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const authorizedVideos = [
    "Q_tdXQQ1ev0", "WOXjbiVN8C0", "P3OEKa10hdc", "Y2_jrR0ddpw", "bSJ6OifYnp4", 
    "U8QfQEsK138", "UsFtVrhwAmM", "SMkiJqScnB0", "VIRduRPSmSc", "ooD60AkPWTA", 
    "fSynb5TFQpA", "0pC88OXQqkU", "bo0ILS4VyWw", "k_oVOadkPAk", "GaB9cB1fOzQ", 
    "stTy8p0K6i8", "eIPlYze2i-U", "bxRCHFzS4rA", "rrcKZ0KdvxI", "gZBXHB8_-as", 
    "nv_-bD3aweI", "Kt5Ql99FGAk", "cukjbMH8Zs4", "mnf0W_I7TSE"
  ];

  // Utility to convert MM:SS to seconds
  const timestampToSeconds = (ts?: string) => {
    if (!ts) return 0;
    const pArr = ts.split(':').map(p => parseInt(p));
    if (pArr.length === 2) return pArr[0] * 60 + pArr[1];
    return pArr[0] || 0;
  };

  // Speech Recognition Setup
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = false;
        recognitionRef.current.lang = 'ar-SA'; // Optimized for Arabic input as requested

        recognitionRef.current.onresult = async (event: any) => {
          const transcript = event.results[0][0].transcript;
          
          // If it's Arabic, translate it to English instantly for the transcript
          const isArabic = /[\u0600-\u06FF]/.test(transcript);
          const finalTranscript = isArabic ? await translateToEnglish(transcript) : transcript;
          
          handleSendMessage(finalTranscript);
          setIsListening(false);
        };

        recognitionRef.current.onerror = () => {
          setIsListening(false);
        };

        recognitionRef.current.onend = () => {
          setIsListening(false);
        };
      }
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const speak = (text: string, lang: 'en' | 'ar') => {
    window.speechSynthesis.cancel(); 
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    const isArabic = /[\u0600-\u06FF]/.test(text);
    const userLang = isArabic ? 'ar' : 'en';

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: text,
      timestamp: new Date(),
      language: userLang,
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setIsTyping(true);

    try {
      const history = messages.map(m => ({
        role: m.role === 'bot' ? 'model' as const : 'user' as const,
        parts: [{ text: m.text }]
      }));

      const botResponseText = await chatWithProfessor(text, history);
      
      // Extract video metadata
      const videoIdMatch = botResponseText.match(/\[REFERENCE_VIDEO_ID:\s*(.*?)\]/);
      const timestampMatch = botResponseText.match(/\[TIMESTAMP:\s*(.*?)\]/);
      const videoId = videoIdMatch ? videoIdMatch[1].trim() : undefined;
      const vTimestamp = timestampMatch ? timestampMatch[1].trim() : "0:00";

      // Clean metadata from text
      let cleanedText = botResponseText
        .replace(/\[REFERENCE_VIDEO_ID:.*?\]/g, "")
        .replace(/\[TIMESTAMP:.*?\]/g, "");

      // Extract dynamic suggestions
      const markers = ["Suggested further queries:", "Suggested Follow-up Questions:", "Suggested questions:"];
      let markerIndex = -1;
      let usedMarker = "";

      for (const m of markers) {
        const idx = cleanedText.indexOf(m);
        if (idx !== -1) {
          markerIndex = idx;
          usedMarker = m;
          break;
        }
      }

      if (markerIndex !== -1) {
        const suggestionText = cleanedText.substring(markerIndex + usedMarker.length);
        const newSuggestions = suggestionText
          .split(/\d\.\s*|\n/)
          .map(s => s.trim().replace(/^-\s*|\*/g, ""))
          .filter(s => s.length > 5)
          .slice(0, 3);
        if (newSuggestions.length > 0) {
          setSuggestions(newSuggestions);
        }
        // Do NOT slice cleanedText here to "DUPLICATE" instead of "MOVE"
      }

      const botMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'bot',
        text: cleanedText,
        timestamp: new Date(),
        language: userLang,
        videoId: videoId,
        videoTimestamp: vTimestamp
      };

      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      console.error(error);
    } finally {
      setIsTyping(false);
    }
  };

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const exportToPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    let yPos = 20;

    // Header
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text("Project Management Q&A Report", pageWidth / 2, yPos, { align: 'center' });
    yPos += 15;

    doc.setFontSize(14);
    doc.text("Executive Summary", 20, yPos);
    yPos += 10;
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text("This report summarizes the educational session with the Auf Academy PM Chatbot, specializing in Project Management for beginners and students.", 20, yPos);
    yPos += 15;

    // Messages
    messages.forEach((msg) => {
      if (yPos > 270) {
        doc.addPage();
        yPos = 20;
      }
      doc.setFontSize(9);
      doc.setTextColor(msg.role === 'user' ? 100 : 37, 99, 235); // User: gray, Bot: blue
      const prefix = msg.role === 'user' ? "STUDENT QUERY: " : "PROFESSOR RESPONSE: ";
      const lines = doc.splitTextToSize(prefix + msg.text.replace(/\[.*?\]\(.*?\)/g, ''), pageWidth - 40);
      doc.text(lines, 20, yPos);
      yPos += (lines.length * 5) + 10;
    });

    // Conclusion
    if (yPos > 250) {
      doc.addPage();
      yPos = 20;
    }
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text("Conclusion", 20, yPos);
    yPos += 10;
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text("The session covered key project management concepts grounded in academic lectures. Students are encouraged to refer to the source videos for comprehensive understanding.", 20, yPos);

    doc.save("pm_session_report.pdf");
  };

  const shareMessage = (text: string, platform: 'whatsapp' | 'email' | 'telegram' | 'onenote') => {
    const encodedText = encodeURIComponent(text);
    const urls = {
      whatsapp: `https://wa.me/?text=${encodedText}`,
      email: `mailto:?subject=Project Management Insight&body=${encodedText}`,
      telegram: `https://t.me/share/url?url=${encodedText}&text=PM Insight`,
      onenote: `https://www.onenote.com/share?text=${encodedText}`,
    };
    window.open(urls[platform], '_blank');
  };

  const filteredMessages = messages.filter(m => 
    m.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col h-screen bg-pm-bg font-sans text-gray-100 overflow-hidden relative">
      {/* Mobile Drawer Overlays */}
      <AnimatePresence>
        {(isSidebarOpen || isGalleryOpen) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setIsSidebarOpen(false); setIsGalleryOpen(false); }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] lg:hidden"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isSidebarOpen && (
          <motion.aside 
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-y-0 left-0 w-72 bg-[#1e293b] border-r border-[#334155] z-[70] p-6 lg:hidden overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-6">
              <span className="text-pm-blue-400 font-bold uppercase text-[10px] tracking-widest">Navigation</span>
              <button onClick={() => setIsSidebarOpen(false)} className="p-2 text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <SidebarContent 
              suggestions={suggestions} 
              onSuggestionClick={(q) => { handleSendMessage(q); setIsSidebarOpen(false); }}
              shareMessage={shareMessage}
              messages={messages}
              exportToPDF={exportToPDF}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isGalleryOpen && (
          <motion.aside 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-y-0 right-0 w-72 bg-[#0a0f1e] border-l border-[#334155] z-[70] p-4 lg:hidden flex flex-col overflow-hidden"
          >
            <div className="flex justify-between items-center mb-4 pb-4 border-b border-[#334155]">
              <span className="text-pm-blue-400 font-bold uppercase text-[10px] tracking-widest">Video Gallery</span>
              <button onClick={() => setIsGalleryOpen(false)} className="p-2 text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-4">
              <VideoGallery authorizedVideos={authorizedVideos} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Header - Styled as per Image 1, now responsive */}
      <header className="px-4 py-4 md:py-6 flex flex-col items-center justify-center border-b border-pm-border bg-[#0a0f1e] shrink-0 relative">
        {/* Mobile controls inside header */}
        <div className="absolute left-4 top-1/2 -translate-y-1/2 lg:hidden">
          <button onClick={() => setIsSidebarOpen(true)} className="p-2 text-pm-blue-400 hover:bg-pm-blue-400/10 rounded-lg transition-colors">
            <Menu size={24} />
          </button>
        </div>
        <div className="absolute right-4 top-1/2 -translate-y-1/2 xl:hidden">
          <button onClick={() => setIsGalleryOpen(true)} className="p-2 text-pm-blue-400 hover:bg-pm-blue-400/10 rounded-lg transition-colors">
            <Play size={24} />
          </button>
        </div>

        <div className="text-center space-y-0.5 md:space-y-1">
          <h2 className="text-[#d4af37] text-lg md:text-3xl font-serif italic font-bold tracking-tight">
            Auf Academy
          </h2>
          <p className="text-[#d4af37] text-[10px] md:text-sm font-serif italic opacity-90">
            Presents
          </p>
          <div className="flex flex-col md:flex-row items-center gap-1 md:gap-2 mt-1 md:mt-2">
            <h1 className="text-sm md:text-3xl font-black text-white tracking-[0.2em] md:tracking-widest uppercase">
              PROJECT MANAGEMENT
            </h1>
            <h1 className="text-sm md:text-3xl font-serif italic text-white/90">
              Assistant
            </h1>
          </div>
        </div>
      </header>

      {/* Main Body: Responsive Panel Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex w-64 md:w-72 bg-[#1e293b] border-r border-[#334155] p-5 flex-col gap-6 overflow-y-auto shrink-0">
          <SidebarContent 
            suggestions={suggestions} 
            onSuggestionClick={handleSendMessage}
            shareMessage={shareMessage}
            messages={messages}
            exportToPDF={exportToPDF}
          />
        </aside>

        {/* Center Dialogue Area */}
        <section className="flex-1 flex flex-col bg-[#0f172a] relative overflow-hidden">
          {/* Header Bar - More compact on mobile */}
          <div className="px-4 md:px-6 py-3 bg-[#0f172a]/80 backdrop-blur-md border-b border-[#334155] flex items-center justify-between z-10">
            <div className="flex items-center gap-2 text-[8px] md:text-[9px] font-mono text-slate-500 tracking-wider">
              <MessageSquare size={10} /> <span className="hidden sm:inline">DIALOGUE_STREAM_CONNECTED</span>
              <span className="sm:hidden">CONNECTED</span>
            </div>
            <div className="relative w-32 md:w-40">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-600" />
              <input type="text" placeholder="SEARCH..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#1e293b] border border-[#334155] rounded-full px-7 py-1 text-[8px] font-mono tracking-widest text-slate-300 focus:outline-none focus:border-pm-blue-400" />
            </div>
          </div>

          {/* Messages Scrollbox */}
          <main className="flex-1 overflow-y-auto px-4 md:px-10 py-6 custom-scrollbar">
            <div className="space-y-8 md:space-y-10 max-w-3xl mx-auto pb-10">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-48 opacity-10 mt-12 md:mt-20 select-none">
                  <MessageSquare size={48} className="mb-4" />
                  <p className="text-[10px] font-mono tracking-[0.3em] uppercase text-center leading-relaxed">Awaiting Academic Query<br/>Initiate Dialogue</p>
                </div>
              )}
              {filteredMessages.map((msg) => (
                <motion.div 
                  key={msg.id} 
                  initial={{ opacity: 0, y: 10 }} 
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex flex-col w-full", msg.role === 'user' ? "items-end" : "items-start")}
                >
                  <div className={cn("max-w-[95%] md:max-w-[90%] p-4 md:p-5 group relative rounded-lg border", 
                    msg.role === 'user' ? "student-bubble" : "professor-bubble")}>
                    <div className="flex justify-between items-center mb-2 md:mb-3">
                      <span className={cn("text-[8px] md:text-[9px] font-bold uppercase tracking-widest", 
                        msg.role === 'user' ? "text-slate-500" : "text-pm-blue-400")}>
                        {msg.role === 'user' ? "Student" : "Professor"}
                      </span>
                      <div className="flex items-center gap-3">
                         {msg.role === 'bot' && (
                           <button onClick={() => speak(msg.text, msg.language)} className="text-slate-500 hover:text-white transition-colors cursor-pointer" title="Listen to text">
                             <Volume2 size={12} />
                           </button>
                         )}
                         <span className="text-[7px] md:text-[8px] text-slate-600 font-mono tracking-tighter">
                          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="flex-1 markdown-body prose prose-invert prose-xs md:prose-sm max-w-none text-slate-200 overflow-hidden leading-relaxed">
                        <Markdown>{msg.text}</Markdown>
                      </div>
                      {msg.role === 'bot' && msg.videoId && (
                        <div className="flex md:flex-col gap-2 w-full md:w-28 shrink-0">
                          <a href={`https://www.youtube.com/watch?v=${msg.videoId}&t=${timestampToSeconds(msg.videoTimestamp)}s`} target="_blank" rel="noopener noreferrer" className="block relative group shadow-2xl flex-1 md:flex-none">
                             <div className="aspect-video md:aspect-auto">
                               <img src={`https://img.youtube.com/vi/${msg.videoId}/mqdefault.jpg`} className="w-full h-full object-cover rounded border border-[#334155] group-hover:border-pm-blue-400 transition-colors" />
                             </div>
                             <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                               <Play size={20} className="fill-white text-white" />
                             </div>
                             <div className="mt-1 text-[7px] md:text-[8px] font-mono text-center text-slate-400 group-hover:text-pm-blue-400 uppercase tracking-widest line-clamp-1 italic">Reference: {msg.videoTimestamp}</div>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
              {isTyping && (
                <div className="flex gap-1.5 p-3 bg-pm-card border-l-4 border-l-pm-blue-400 rounded w-fit mr-auto animate-pulse">
                  <div className="w-1 md:w-1.5 h-1 md:h-1.5 bg-pm-blue-400 rounded-full" />
                  <div className="w-1 md:w-1.5 h-1 md:h-1.5 bg-pm-blue-400 rounded-full" />
                  <div className="w-1 md:w-1.5 h-1 md:h-1.5 bg-pm-blue-400 rounded-full" />
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          </main>

          {/* User Input Drawer - Optimized for mobile */}
          <div className="px-4 md:px-6 py-4 border-t border-[#334155] bg-[#0f172a]/95 backdrop-blur-sm shadow-[0_-10px_20px_rgba(0,0,0,0.4)]">
            <div className="max-w-3xl mx-auto flex items-center gap-2 md:gap-3">
              <div className="flex-1 relative">
                <input type="text" placeholder="Type query..." value={inputText} onChange={(e) => setInputText(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage(inputText)}
                  className="w-full bg-[#1e293b] border border-[#334155] rounded-xl px-4 py-3 md:py-3.5 text-sm focus:outline-none focus:border-pm-blue-400 text-slate-100 pr-10 shadow-inner" />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button 
                    onClick={toggleListening} 
                    className={cn(
                      "p-2 rounded-full transition-all", 
                      isListening ? "text-red-500 bg-red-500/10 animate-pulse" : "text-slate-500 hover:text-white hover:bg-slate-700"
                    )} 
                    title="Voice Input"
                  >
                    <Mic size={20} />
                  </button>
                </div>
              </div>
              <button 
                onClick={() => handleSendMessage(inputText)} 
                disabled={!inputText.trim()} 
                className="bg-pm-blue-600 text-white p-3 md:p-3.5 rounded-xl hover:bg-pm-blue-500 transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-lg shadow-blue-900/30 shrink-0"
              >
                <ArrowRight size={22} />
              </button>
            </div>
          </div>
        </section>

        {/* Desktop Right Sidebar */}
        <aside className="hidden xl:flex w-72 bg-[#0a0f1e] border-l border-[#334155] flex-col overflow-hidden">
           <div className="p-4 border-b border-[#334155] bg-[#1e293b]/30">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-pm-blue-400">Academy Lecture Pool</h3>
           </div>
           <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
              <VideoGallery authorizedVideos={authorizedVideos} />
           </div>
        </aside>
      </div>

      {/* Footer - Compact and centered */}
      <footer className="px-4 py-2 bg-[#0a0f1e] border-t border-pm-border text-center shrink-0">
        <p className="text-[8px] md:text-[10px] text-slate-600 font-mono uppercase tracking-[0.1em] md:tracking-[0.2em]">
          All Copyrights reserved for Auf Academy @2026
        </p>
      </footer>
    </div>
  );
}

// Sub-components for better organization and code reuse

function SidebarContent({ suggestions, onSuggestionClick, shareMessage, messages, exportToPDF }: any) {
  return (
    <>
      <div>
        <h3 className="text-[10px] font-bold uppercase text-slate-500 mb-4 tracking-widest border-b border-slate-700 pb-2">
          Suggested Queries
        </h3>
        <div className="flex flex-col gap-3">
          {suggestions.map((query: string, i: number) => (
            <button
              key={i}
              onClick={() => onSuggestionClick(query)}
              className="text-left text-sm py-1.5 px-2 rounded-lg hover:bg-[#334155] text-slate-300 hover:text-white transition-all duration-200 border border-transparent hover:border-pm-blue-400/30"
            >
              {query}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[#0f172a] p-4 rounded-xl border border-[#334155] shadow-lg">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-7 h-7 rounded bg-pm-blue-400/20 text-pm-blue-400 flex items-center justify-center text-xs font-bold">PM</div>
          <span className="text-[9px] font-bold uppercase text-slate-400">Grounding Active</span>
        </div>
        <p className="text-[10px] text-slate-500 italic leading-relaxed">"Every response is strictly derived from verified YouTube academy transcriptions."</p>
      </div>

      <div className="flex flex-col gap-2">
        <button onClick={() => shareMessage(messages[messages.length-1]?.text || '', 'whatsapp')} className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-[11px] font-bold uppercase text-slate-300 hover:bg-[#334155] transition-all flex items-center justify-between group">
          <span>Share WhatsApp</span> <Share2 size={16} className="text-green-500" />
        </button>
        <button onClick={() => shareMessage(messages[messages.length-1]?.text || '', 'telegram')} className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-[11px] font-bold uppercase text-slate-300 hover:bg-[#334155] transition-all flex items-center justify-between group">
          <span>Share Telegram</span> <Send size={16} className="text-blue-400 transform -rotate-12" />
        </button>
        <button onClick={() => shareMessage(messages[messages.length-1]?.text || '', 'email')} className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-[11px] font-bold uppercase text-slate-300 hover:bg-[#334155] transition-all flex items-center justify-between group">
          <span>Share via Email</span> <Plus size={16} className="text-pm-gold" />
        </button>
        <button onClick={exportToPDF} className="bg-pm-blue-600/10 border border-pm-blue-600/20 p-3.5 rounded-lg flex items-center justify-between hover:bg-pm-blue-600/20 transition-all text-left mt-2">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-pm-blue-400 uppercase tracking-tighter">Export PDF</span>
            <span className="text-[8px] text-slate-500 uppercase font-mono">Dialogue Record</span>
          </div>
          <Download size={18} className="text-pm-blue-400" />
        </button>
      </div>

      <div className="mt-auto pt-4 border-t border-slate-700 flex items-center gap-2">
        <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
        <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest">Professor Active</span>
      </div>
    </>
  );
}

function VideoGallery({ authorizedVideos }: { authorizedVideos: string[] }) {
  return (
    <>
      {authorizedVideos.map((id, index) => (
        <a key={id} href={`https://youtu.be/${id}`} target="_blank" rel="noopener noreferrer" 
          className="block group bg-[#111827] border border-[#1e293b] rounded-xl overflow-hidden hover:border-pm-blue-400 transition-all transform hover:-translate-y-1 shadow-lg">
            <div className="aspect-video relative overflow-hidden">
              <img src={`https://img.youtube.com/vi/${id}/mqdefault.jpg`} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt="Video cover" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                <Play size={24} className="text-white fill-white/20" />
              </div>
              <div className="absolute top-2 left-2 bg-black/80 px-2 py-0.5 rounded text-[8px] font-mono text-white border border-white/10 uppercase">Lecture {index + 1}</div>
            </div>
            <div className="p-3">
              <p className="text-[10px] font-bold text-slate-300 uppercase tracking-tighter line-clamp-1 group-hover:text-pm-blue-400 transition-colors">Course Module {index + 1}</p>
              <p className="text-[8px] text-slate-500 font-mono mt-1 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-700"></span>
                REF_ID: {id}
              </p>
            </div>
        </a>
      ))}
    </>
  );
}

