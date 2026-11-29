import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight, AlertCircle, Sparkles, Phone, CheckCircle, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { storeService } from '../../services/storeService';

interface LoginPageProps {
  onSuccess: () => void;
  onBackToStore: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onBackToStore }) => {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [showResetNewPass, setShowResetNewPass] = useState(false);
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [showResetConfirmPass, setShowResetConfirmPass] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);

    setTimeout(() => {
      const ok = storeService.login(email, password);
      setIsLoading(false);
      if (ok) {
        onSuccess();
      } else {
        setError('Invalid email or password. Please verify your credentials.');
      }
    }, 400);
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!resetPhone.trim()) {
      setError('Please enter your registered mobile number.');
      return;
    }
    if (resetNewPass.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (resetNewPass !== resetConfirmPass) {
      setError('New password and confirmation do not match.');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      const res = storeService.resetAdminPasswordWithPhone(resetPhone, resetNewPass);
      setIsLoading(false);
      if (res.success) {
        setSuccessMsg('پاسورڈ کامیابی کے ساتھ تبدیل ہو گیا ہے! اب آپ اپنے نئے پاسورڈ سے لاگ ان کر سکتے ہیں۔');
        setResetPhone('');
        setResetNewPass('');
        setResetConfirmPass('');
        setPassword('');
        setMode('login');
      } else {
        setError(res.message);
      }
    }, 400);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 flex flex-col justify-center items-center p-4 selection:bg-[#748C48] selection:text-white relative">
      {/* Background ambient accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-[#748C48]/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-10 left-1/3 w-[400px] h-[300px] bg-[#252E15]/5 blur-[100px] rounded-full" />
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Header Logo */}
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#252E15] flex items-center justify-center shadow-lg shadow-[#252E15]/20 mb-3 border border-[#3E4D23]">
            <ShieldCheck className="w-7 h-7 text-[#C5E18A]" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#748C48]/15 border border-[#748C48]/30 text-xs font-semibold text-[#252E15] mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#748C48]" />
            <span>Spree Commerce CRM Engine</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
            {mode === 'login' ? 'TIBRA NATURALS Store Administrator' : 'Admin Password Recovery'}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {mode === 'login'
              ? 'Sign in to manage inventory, live orders, prices and sales'
              : 'Verify with your registered mobile number to reset admin password'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-zinc-200/90 rounded-3xl p-7 sm:p-8 shadow-xl shadow-zinc-200/70">
          {error && (
            <div className="mb-5 flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-5 flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
              <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase tracking-wider mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="Enter your email address"
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-[#748C48] focus:bg-white focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-zinc-700 uppercase tracking-wider">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-medium text-[#748C48] hover:text-[#5F7339] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter your password"
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-[#748C48] focus:bg-white focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-11 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                    tabIndex={-1}
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-[#748C48] hover:bg-[#5F7339] active:scale-[0.99] text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-md shadow-[#748C48]/30 transition duration-150 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Sign In to Admin Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase tracking-wider mb-2">
                  Registered Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    required
                    placeholder="Enter registered mobile number"
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-[#748C48] focus:bg-white focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition"
                  />
                </div>
                <span className="text-[11px] text-zinc-500 mt-1 block">
                  Enter your store administrator phone number to verify identity.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase tracking-wider mb-2">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showResetNewPass ? 'text' : 'password'}
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    required
                    placeholder="Enter new password (min. 6 chars)"
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-[#748C48] focus:bg-white focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-11 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetNewPass(!showResetNewPass)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                    tabIndex={-1}
                    title={showResetNewPass ? "Hide password" : "Show password"}
                  >
                    {showResetNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase tracking-wider mb-2">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showResetConfirmPass ? 'text' : 'password'}
                    value={resetConfirmPass}
                    onChange={(e) => setResetConfirmPass(e.target.value)}
                    required
                    placeholder="Re-enter new password"
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-[#748C48] focus:bg-white focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-11 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetConfirmPass(!showResetConfirmPass)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                    tabIndex={-1}
                    title={showResetConfirmPass ? "Hide password" : "Show password"}
                  >
                    {showResetConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-[#748C48] hover:bg-[#5F7339] active:scale-[0.99] text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-md shadow-[#748C48]/30 transition duration-150 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Reset & Save New Password</span>
                      <CheckCircle className="w-4 h-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="w-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition duration-150 cursor-pointer text-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </form>
          )}

          {/* Back to store navigation */}
          <div className="mt-6 pt-5 border-t border-zinc-100 flex items-center justify-center text-xs">
            <button
              type="button"
              onClick={onBackToStore}
              className="text-zinc-500 hover:text-zinc-800 transition cursor-pointer font-medium"
            >
              ← Back to Storefront
            </button>
          </div>
        </div>

        {/* Security badge footer */}
        <p className="text-center text-xs text-zinc-500 mt-6">
          TIBRA NATURALS • Authentic Botanical Wellness Pakistan
        </p>
      </div>
    </div>
  );
};
