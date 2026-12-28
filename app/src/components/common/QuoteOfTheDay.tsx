import { useState, useEffect } from 'react';
import { X, Sparkles, Quote } from 'lucide-react';
import { getQuoteOfTheDay } from '../../data/quotes';

export function QuoteOfTheDay() {
  const [isVisible, setIsVisible] = useState(true);
  const [quote, setQuote] = useState<{ text: string; author: string } | null>(null);

  useEffect(() => {
    // Always show quote on page load
    setQuote(getQuoteOfTheDay());
  }, []);

  const handleClose = () => {
    setIsVisible(false);
  };

  if (!isVisible || !quote) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className={`absolute inset-0 backdrop-blur-md bg-[var(--surface-raised)]`}
        onClick={handleClose}
      />
      
      {/* Modal */}
      <div 
        className="relative w-full max-w-lg animate-slide-up overflow-hidden rounded-[2rem] bg-[var(--surface-raised)] shadow-[var(--shadow-elevated)]"
      >
        {/* Close button */}
        <button
          aria-label="Dismiss quote"
          onClick={handleClose}
          className={`absolute top-4 right-4 p-2 rounded-full transition-colors z-10 ${
            'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] '
          }`}
        >
          <X size={20} />
        </button>

        {/* Content */}
        <div className="relative p-8 pt-8">
          {/* Header */}
          <div className="flex items-center justify-center space-x-2 mb-6">
            <Sparkles className={`w-5 h-5 text-[var(--warning)] `} />
            <span className={`text-sm font-medium text-[var(--warning)] `}>
              Quote of the Day
            </span>
            <Sparkles className={`w-5 h-5 text-[var(--warning)] `} />
          </div>

          {/* Quote */}
          <div className="relative">
            <Quote className={`absolute -top-2 -left-2 w-8 h-8 text-[var(--action)] `} />
            <p className={`text-xl md:text-2xl font-medium leading-relaxed text-center px-6 text-[var(--ink)]`}>
              {quote.text}
            </p>
          </div>

          {/* Author */}
          <p className={`text-center mt-6 text-[var(--action)] `}>
            — {quote.author}
          </p>

          {/* Action button */}
          <div className="mt-8 flex justify-center">
            <button
              onClick={handleClose}
              className="btn-primary px-8 py-3 rounded-full text-white font-medium flex items-center space-x-2"
            >
              <span>Let's Get Started!</span>
              <Sparkles size={16} />
            </button>
          </div>

          {/* Footer text */}
          <p className={`text-center text-xs mt-6 text-[var(--ink-muted)] `}>
            New quote every day • {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>
    </div>
  );
}
