import React from "react";
import Icon from "./Icon.jsx";
import { USERS, ROLES } from "../lib/roles.js";

const ROLE_META = {
  utama: {
    icon: "shield",
    badge: "Pemilik / Manajer",
    hint: "Atur modal, setujui rencana & bahan, pantau laba",
  },
  produksi: {
    icon: "bread",
    badge: "Tim Dapur",
    hint: "Jalankan jadwal & 8 tahap produksi, kelola bahan",
  },
  kasir: {
    icon: "wallet",
    badge: "Front Office",
    hint: "Jual roti di Kasir POS, catat pesanan & cek stok",
  },
};

export default function Login({ onLogin }) {
  return (
    <div className="login-wrap">
      <div className="login-card">
        <section className="login-panel">
          <div className="login-brand">
            <div className="login-brand-row">
              <div className="logo-badge"><Icon name="bread" size={20} style={{ color: "#fff" }} /></div>
              <div>
                <b>TEFA Bakery</b>
                <span>Sistem Produksi, Stok & Kasir</span>
              </div>
            </div>
          </div>
          <div className="login-demo">
            <b>Pilih peran untuk masuk</b>
            <p className="login-subcopy">Setiap peran hanya menampilkan menu yang dibutuhkan agar pekerjaan lebih cepat dan fokus.</p>
            {USERS.map((u) => {
              const meta = ROLE_META[u.role] || {};
              return (
                <button key={u.username} type="button" className={"role-card-btn role-" + u.role} onClick={() => onLogin(u)}>
                  <span className="role-card-ico"><Icon name={meta.icon || "grid"} size={20} /></span>
                  <span className="role-card-body">
                    <span className="role-card-top">
                      <strong>{ROLES[u.role].label}</strong>
                      <span className="role-card-tag">{meta.badge}</span>
                    </span>
                    <small>{meta.hint}</small>
                  </span>
                  <span className="role-card-arrow"><Icon name="arrowR" size={16} /></span>
                </button>
              );
            })}
          </div>
          <small className="login-footer">Mode demo: klik salah satu peran di atas untuk langsung masuk.</small>
        </section>
        <section className="login-showcase" aria-label="Informasi TEFA Bakery">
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
          <div className="login-showcase-copy">
            <b>Kelola TEFA Bakery dengan Mudah</b>
            <span>Dari perencanaan modal, proses dapur, gudang bahan, hingga kasir penjualan dalam satu alur terpadu.</span>
          </div>
        </section>
      </div>
    </div>
  );
}
