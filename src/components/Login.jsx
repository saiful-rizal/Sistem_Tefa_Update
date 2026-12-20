import React, { useState } from "react";
import Icon from "./Icon.jsx";

export default function Login({ onLogin }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");

  const submitLogin = async (event) => {
    event.preventDefault();
    setLoginError("");
    const success = await onLogin({ username: identifier.trim(), password });
    if (!success) setLoginError("Username/email atau kata sandi salah. Periksa kembali lalu coba lagi.");
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <section className="login-showcase" aria-label="Informasi TEFA Bakery">
          <div className="login-showcase-copy">
            <span className="login-eyebrow">SISTEM TERPADU TEFA BAKERY</span>
            <b>Operasional bakery, lebih mudah dikelola.</b>
            <span>Kelola perencanaan, produksi, stok bahan, dan penjualan dalam satu dashboard.</span>
          </div>
          <div className="login-art" aria-hidden="true">
            <div className="login-orbit login-orbit-one" />
            <div className="login-orbit login-orbit-two" />
            <div className="login-diamond login-diamond-one" />
            <div className="login-diamond login-diamond-two" />
            <div className="login-laptop">
              <div className="login-screen">
                <div className="login-screen-sidebar" />
                <div className="login-screen-content">
                  <i /><i /><i />
                  <span /><span /><span />
                </div>
              </div>
              <div className="login-laptop-base" />
            </div>
          </div>
          <div className="login-role-list" aria-label="Peran pengguna">
            <span>Admin Utama</span>
            <span>Admin Produksi</span>
            <span>Kasir</span>
          </div>
        </section>

        <section className="login-panel">
          <div className="login-brand">
            <div className="login-brand-row">
              <span className="login-brand-mark"><Icon name="loaf" size={24} /></span>
              <div>
                <b>TEFA Bakery</b>
                <span>Sistem Produksi, Stok & Kasir</span>
              </div>
            </div>
          </div>
          <div className="login-form-heading">
            <h1>Selamat datang kembali</h1>
            <p>Masuk dengan username/email dan kata sandi akun Anda.</p>
          </div>
          <form className="login-form" onSubmit={submitLogin}>
            <div className="login-field">
              <label htmlFor="login-identifier">Username atau email</label>
              <input
                id="login-identifier"
                name="username"
                type="text"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="Masukkan username atau email"
                autoComplete="username"
                required
                autoFocus
              />
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Kata sandi</label>
              <div className="login-password-control">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={18} />
                </button>
              </div>
            </div>
            {loginError && <div className="login-error" role="alert">{loginError}</div>}
            <button type="submit" className="primary-btn login-submit">
              Masuk <Icon name="arrowR" size={16} />
            </button>
          </form>
          <p className="login-role-note">Akses dashboard ditentukan otomatis sesuai peran akun Anda.</p>
        </section>
      </div>
    </div>
  );
}
