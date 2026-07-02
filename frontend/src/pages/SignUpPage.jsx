import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getOrCreateIdentityKeyPair } from '../services/e2e';
import toast from 'react-hot-toast';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

const INTERESTS = ['music', 'sports', 'gaming', 'movies', 'travel', 'food', 'art', 'tech', 'fitness', 'reading', 'photography', 'dance'];

export default function SignUpPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [form, setForm] = useState({
    username: '', email: '', password: '', confirmPassword: '',
    age: '', gender: '', state: '', interests: [], profilePicture: null,
  });
  const [errors, setErrors] = useState({});

  const set = (field, val) => {
    setForm(p => ({ ...p, [field]: val }));
    setErrors(p => ({ ...p, [field]: '' }));
  };

  const validateStep1 = () => {
    const e = {};
    if (!form.username || form.username.length < 3) e.username = 'Username must be at least 3 characters';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Invalid email address';
    if (form.password.length < 8) e.password = 'Password must be at least 8 characters';
    if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(form.password)) e.password = 'Password must include uppercase, lowercase, and number';
    if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = () => {
    const e = {};
    const age = parseInt(form.age);
    if (!form.age || isNaN(age) || age < 1 || age > 100 || !Number.isInteger(parseFloat(form.age)))
      e.age = 'Age must be a whole number between 1 and 100';
    if (!form.gender) e.gender = 'Please select a gender';
    if (!form.state) e.state = 'Please select your state';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
  };

  const handlePicture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be under 5MB'); return; }
    set('profilePicture', file);
    setPreview(URL.createObjectURL(file));
  };

  const toggleInterest = (i) => {
    set('interests', form.interests.includes(i) ? form.interests.filter(x => x !== i) : [...form.interests, i]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('username', form.username);
      fd.append('email', form.email);
      fd.append('password', form.password);
      fd.append('age', form.age);
      fd.append('gender', form.gender);
      fd.append('state', form.state);
      fd.append('interests', JSON.stringify(form.interests));
      if (form.profilePicture) fd.append('profilePicture', form.profilePicture);

      const keyPair = await getOrCreateIdentityKeyPair();
      if (keyPair?.publicKeyPem) {
        fd.append('publicKey', keyPair.publicKeyPem);
      }

      await signup(fd);
      toast.success('Account created! Welcome to SmartConnect!');
      navigate('/chats');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:16, background:'var(--bg-base)' }}>
      <div style={{ width:'100%', maxWidth:440 }}>
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', width:64, height:64, borderRadius:20, background:'var(--accent)', marginBottom:16 }}>
            <span className="text-white font-bold text-2xl">SC</span>
          </div>
          <h1 style={{ fontSize:28, fontWeight:700, color:'var(--text-primary)' }}>Create Account</h1>
          <p style={{ color:'var(--text-faint)', marginTop:8 }}>Step {step} of 3</p>
          {/* Progress */}
          <div style={{ display:'flex', gap:8, justifyContent:'center', marginTop:12 }}>
            {[1, 2, 3].map(s => (
              <div key={s} style={{ height:6, borderRadius:3, width: s <= step ? 48 : 32, background: s <= step ? 'var(--accent)' : 'var(--bg-border)', transition:'all 0.3s' }} />
            ))}
          </div>
        </div>

        <div style={{ background:'var(--glass-bg)', backdropFilter:'blur(12px)', border:'1px solid var(--bg-elevated)', borderRadius:16, padding:32 }}>
          <form onSubmit={step === 3 ? handleSubmit : e => { e.preventDefault(); handleNext(); }} noValidate>
            
            {step === 1 && (
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <h2 className="text-lg font-semibold text-white mb-4">Account Details</h2>
                {[
                  { id: 'username', label: 'Username', type: 'text', placeholder: 'john_doe' },
                  { id: 'email', label: 'Email', type: 'email', placeholder: 'you@example.com' },
                ].map(({ id, label, type, placeholder }) => (
                  <div key={id}>
                    <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }} htmlFor={id}>{label}</label>
                    <input id={id} type={type} className="input-field"
                      style={{ borderColor: errors[id] ? 'var(--danger)' : undefined }}
                      placeholder={placeholder}
                      value={form[id]} onChange={e => set(id, e.target.value)} />
                    {errors[id] && <p className="text-red-400 text-xs mt-1">{errors[id]}</p>}
                  </div>
                ))}
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }} htmlFor="password">Password</label>
                  <input id="password" type="password" className="input-field" style={{ borderColor: errors.password ? 'var(--danger)' : undefined }}
                    placeholder="Min 8 chars, upper, lower, number"
                    value={form.password} onChange={e => set('password', e.target.value)} />
                  {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password}</p>}
                </div>
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }} htmlFor="confirmPassword">Confirm Password</label>
                  <input id="confirmPassword" type="password" className="input-field" style={{ borderColor: errors.confirmPassword ? 'var(--danger)' : undefined }}
                    placeholder="Repeat your password"
                    value={form.confirmPassword} onChange={e => set('confirmPassword', e.target.value)} />
                  {errors.confirmPassword && <p className="text-red-400 text-xs mt-1">{errors.confirmPassword}</p>}
                </div>
              </div>
            )}

            {step === 2 && (
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <h2 className="text-lg font-semibold text-white mb-4">Personal Info</h2>
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }} htmlFor="age">Age (1–100)</label>
                  <input id="age" type="number" min={1} max={100} className="input-field" style={{ borderColor: errors.age ? 'var(--danger)' : undefined }}
                    placeholder="Your age" value={form.age} onChange={e => set('age', e.target.value)} />
                  {errors.age && <p className="text-red-400 text-xs mt-1">{errors.age}</p>}
                </div>
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }}>Gender</label>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                    {['male', 'female', 'non-binary', 'prefer-not-to-say'].map(g => (
                      <button key={g} type="button"
                        style={{ padding:'10px 12px', borderRadius:12, fontSize:13, fontWeight:500, textTransform:'capitalize', cursor:'pointer', border:`1px solid ${form.gender===g ? 'var(--accent)' : 'var(--bg-border)'}`, background: form.gender===g ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: form.gender===g ? 'var(--accent-light)' : 'var(--text-muted)' }}
                        onClick={() => set('gender', g)}>
                        {g.replace(/-/g, ' ')}
                      </button>
                    ))}
                  </div>
                  {errors.gender && <p className="text-red-400 text-xs mt-1">{errors.gender}</p>}
                </div>
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:4 }} htmlFor="state">State (India)</label>
                  <select id="state" className="input-field" style={{ borderColor: errors.state ? 'var(--danger)' : undefined }}
                    value={form.state} onChange={e => set('state', e.target.value)}>
                    <option value="">Select your state</option>
                    {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  {errors.state && <p className="text-red-400 text-xs mt-1">{errors.state}</p>}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5 page-transition">
                <h2 className="text-lg font-semibold text-white mb-4">Profile Setup</h2>
                {/* Profile Picture */}
                <div className="flex flex-col items-center gap-3">
                  <div style={{ position:'relative', width:96, height:96, borderRadius:'50%', overflow:'hidden', background:'var(--bg-elevated)', border:'2px solid var(--accent-dim)' }}>
                    {preview ? (
                      <img src={preview} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div style={{ width:'100%', height:'100%', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--text-faint)' }}>
                        <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                      </div>
                    )}
                  </div>
                  <label style={{ cursor:'pointer', fontSize:13, color:'var(--accent-light)', fontWeight:600 }}>
                    Upload Profile Picture
                    <input type="file" className="hidden" accept="image/*" onChange={handlePicture} />
                  </label>
                  <p style={{ fontSize:11, color:'var(--text-faint)' }}>Optional · Max 5MB</p>
                </div>

                {/* Interests */}
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'var(--text-secondary)', marginBottom:6 }}>Interests (optional)</label>
                  <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
                    {INTERESTS.map(i => (
                      <button key={i} type="button"
                        style={{ padding:'6px 14px', borderRadius:20, fontSize:13, textTransform:'capitalize', cursor:'pointer', border:`1px solid ${form.interests.includes(i) ? 'var(--accent)' : 'var(--bg-border)'}`, background: form.interests.includes(i) ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: form.interests.includes(i) ? 'var(--accent-light)' : 'var(--text-muted)' }}
                        onClick={() => toggleInterest(i)}>
                        {i}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display:'flex', gap:10, marginTop:20 }}>
              {step > 1 && (
                <button type="button" onClick={() => setStep(s => s - 1)} className="btn-secondary" style={{ flex:1 }}>
                  Back
                </button>
              )}
              <button type="submit" className="btn-primary" style={{ flex:1, padding:'12px 16px' }} disabled={loading}>
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Creating...
                  </span>
                ) : step < 3 ? 'Continue' : 'Create Account'}
              </button>
            </div>
          </form>

          <p style={{ textAlign:'center', color:'var(--text-faint)', marginTop:20, fontSize:13 }}>
            Already have an account?{' '}
            <Link to="/signin" style={{ color:'var(--accent-light)', fontWeight:600, textDecoration:'none' }}>Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
