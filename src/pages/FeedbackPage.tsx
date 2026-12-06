import { AlertCircle, CheckCircle2, Loader2, Star } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type { FeedbackItem } from '../types/pdf';

export function FeedbackPage() {
  const { session } = useAuth();
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState<FeedbackItem['category']>('Suggestion');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitted(false);

    if (message.trim().length < 5) {
      setError('Please write at least 5 characters.');
      return;
    }

    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify({ rating, category, message: message.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit feedback.');
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto border border-slate-200 rounded-lg p-6 sm:p-8 bg-white space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Feedback & Issue Report</h1>
          <p className="text-sm text-slate-600 mt-1">
            Tell us about a conversion issue, bug, or feature suggestion. Please do not paste confidential document text or passwords.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {submitted && (
          <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Thank you. Your feedback has been recorded for review.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-[#0F172A] mb-2">Rating (1–5)</label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Rate ${n} out of 5`}
                  onClick={() => setRating(n)}
                  className={`p-2 rounded-md border ${
                    n <= rating
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-700'
                      : 'border-slate-300 text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <Star className="w-5 h-5 fill-current" aria-hidden="true" />
                </button>
              ))}
              <span className="text-sm font-mono text-slate-600 ml-2">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackItem['category'])}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Suggestion">Suggestion</option>
              <option value="Bug Report">Bug Report</option>
              <option value="Conversion Problem">Conversion Problem</option>
              <option value="General Feedback">General Feedback</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Details</label>
            <textarea
              rows={5}
              required
              minLength={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened, which PDF tool you used, and any suggestions..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-md min-h-[44px]"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Submit Feedback</span>
          </button>
        </form>
      </div>
    </div>
  );
}
