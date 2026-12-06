# To-do Manager API — Mahasiswa Teknik Informatika Untad

RESTful & GraphQL API untuk manajemen tugas kuliah per mata kuliah bagi mahasiswa Teknik Informatika Universitas Tadulako (Untad), dilengkapi otentikasi berlapis (`x-api-key`, JWT HMAC-SHA256, `scrypt` password hash, role & ownership), integrasi hari libur nasional Indonesia (**Nager.Date**) serta prakiraan cuaca Kota Palu (**Open-Meteo**), versioning `/v1` & `/v2`, dokumentasi **OpenAPI 3.0.3**, **Postman Collection Runner**, dan **Client Console**.

> **Mata Kuliah:** Rekayasa API (F09252013) — Final Project (Sub-CPMK 5)  
> **Repositori:** `https://github.com/nurainiarum/Project-Final-API`  
> **Pengembang:** Nur'aini Asmaningrum (F5512520081)

---

## Prasyarat

- **Node.js** versi **20.6** atau lebih baru (mendukung `--env-file=.env` dan `fetch` bawaan)
- **npm** versi 10 atau lebih baru

---

## Instalasi dan Menjalankan

1. Pasang dependensi proyek:
   ```bash
   npm ci
   ```
2. Salin `.env.example` menjadi `.env` lalu isi variabel environment (`API_KEY`, `JWT_SECRET`, `PORT`):
   ```bash
   # Linux / macOS
   cp .env.example .env

   # Windows (PowerShell / CMD)
   copy .env.example .env
   ```
3. Buat akun uji lokal (`data/users.json` tidak di-commit ke Git):
   ```bash
   node buat-user.js admin admin123 admin
   node buat-user.js mahasiswa1 mhs123 mahasiswa
   node buat-user.js mahasiswa2 mhs123 mahasiswa
   ```
4. Jalankan server API (memuat `.env` otomatis):
   ```bash
   npm start
   ```
   Server berjalan di `http://localhost:3000`.
5. Jalankan seluruh pengujian otomatis:
   ```bash
   npm test
   ```
6. Jalankan Client Console (pastikan server sedang aktif di terminal lain):
   ```bash
   node --env-file=.env console/client.js
   ```

---

## Cara Menjalankan Postman Collection

1. Buka Postman lalu import `postman/collection.json` dan `postman/environment.json`.
2. Pilih environment **Project Final API - Local**, lalu isi nilai `apiKey`, `adminUser`, `adminPass`, `mahasiswaUser`, dan `mahasiswaPass` sesuai `.env` dan akun uji lokal Anda.
3. Buka **Collection Runner**, pilih seluruh folder (`1-Auth`, `2-Courses`, `3-Tasks`, `4-GraphQL`, `5-v1`), lalu klik **Run**. Request login otomatis menyimpan token ke environment dan data uji yang dibuat akan dibersihkan kembali sehingga dapat dijalankan berulang kali.

---

## Kontrak Resource

### 1. `courses` (`data/courses.json`)
| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `number` | Ya | Identifier unik mata kuliah |
| `kode` | `string` | Ya | Kode mata kuliah (unik) |
| `nama` | `string` | Ya | Nama mata kuliah |
| `dosen` | `string` | Ya | Nama dosen pengampu |
| `semester` | `number` | Ya | Semester perkuliahan |

### 2. `tasks` (`data/tasks.json`)
| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Ya | Identifier unik tugas |
| `courseId` | `number` | Ya | Referensi ke `courses.id` |
| `ownerId` | `string` | Ya | ID pemilik tugas (`users.id`) |
| `title` | `string` | Ya | Judul tugas |
| `description` | `string` | Tidak | Deskripsi tugas |
| `priority` | `string` | Tidak | `low` \| `medium` \| `high` (default `medium`) |
| `status` | `string` | Tidak | `pending` \| `in-progress` \| `done` (default `pending`) |
| `deadline` | `object \| string \| null` | Tidak | `/v2`: `{ date, isHoliday, holidayName }`; `/v1` & penyimpanan: `YYYY-MM-DD` atau `null` |
| `tags` | `string[]` | Tidak | Daftar tag tugas |
| `createdAt` | `string` | Ya | Timestamp ISO 8601 |
| `updatedAt` | `string` | Ya | Timestamp ISO 8601 |

### 3. `users` (`data/users.json` — internal, diabaikan oleh `.gitignore`)
| Field | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `string` | Identifier unik pengguna |
| `username` | `string` | Username untuk login |
| `passwordHash` | `string` | Hash `scrypt` dengan salt acak (`salt:hash`) |
| `role` | `string` | `admin` atau `mahasiswa` |

---

## Daftar Endpoint

### Endpoint `/v2` (Utama)
| Metode | Path | Role | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/v2/auth/login` | Publik (wajib `x-api-key`) | Login dan mengembalikan JWT token (berlaku 1 jam) |
| `GET` | `/v2/courses` | `admin`, `mahasiswa` | Daftar mata kuliah (filter `?semester=`) |
| `GET` | `/v2/courses/:id` | `admin`, `mahasiswa` | Detail mata kuliah |
| `POST` | `/v2/courses` | `admin` | Tambah mata kuliah (`201` + `Location`, `409` jika `kode` bentrok) |
| `PUT` | `/v2/courses/:id` | `admin` | Perbarui mata kuliah |
| `DELETE` | `/v2/courses/:id` | `admin` | Hapus mata kuliah (`200`, atau `409` jika masih dipakai `tasks`) |
| `GET` | `/v2/tasks` | `admin`, `mahasiswa` | Daftar tugas (filter `?status=`, `?priority=`, `?courseId=`) |
| `GET` | `/v2/tasks/:id` | `admin`, `mahasiswa` | Detail tugas |
| `GET` | `/v2/tasks/:id/deadline-info` | `admin`, `mahasiswa` | Gabungan info hari libur (**Nager.Date**) + cuaca Palu (**Open-Meteo**) |
| `POST` | `/v2/tasks` | `admin`, `mahasiswa` | Buat tugas baru (`201` + `Location`, `400` jika `courseId` tidak ada) |
| `PUT` | `/v2/tasks/:id` | `admin`, `mahasiswa` (milik sendiri) | Perbarui tugas (`403` jika mahasiswa mengubah milik orang lain) |
| `DELETE` | `/v2/tasks/:id` | `admin` | Hapus tugas (`200` JSON; role `mahasiswa` menerima `403`) |

### Endpoint `/v1` (Deprecated)
Seluruh response `/v1` menyertakan header `Sunset: Thu, 31 Dec 2026 23:59:59 GMT`, `Deprecation: true`, dan `Link: </v2/tasks>; rel="successor-version"`.

| Metode | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/tasks` | Wajib `x-api-key` | Daftar tugas dalam bentuk data lama (`/v1`) |
| `GET` | `/v1/tasks/:id` | Wajib `x-api-key` | Detail tugas dalam bentuk data lama (`/v1`) |

### Endpoint GraphQL
| Metode | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/graphql` | Wajib `x-api-key` + `Bearer token` (`admin`, `mahasiswa`) | Query `tasks(status)`, `task(id)`, `courses`, related data `task.course` & `course.tasks`, serta mutation `createTask` |

---

## Breaking Change `/v2` & Aturan Penting

1. **Field `deadline` menjadi objek pada `/v2`:** `{ "date": "2026-12-25", "isHoliday": false, "holidayName": null }` (pada `/v1` berupa string `"2026-12-25"`).
2. **Wrapper response `{ data, meta }`:** seluruh response sukses `/v2` dibungkus `{ "data": ..., "meta": { "version": "v2", ... } }`.
3. **Format error seragam:** `{ "error": "pesan singkat" }`.
4. **Header wajib:**
   - `x-api-key`: wajib pada **semua** request (`401` jika tidak ada/salah).
   - `Authorization: Bearer <token>`: wajib pada endpoint terlindungi (`401` jika token hilang/tidak valid/kedaluwarsa, `403` jika role/kepemilikan tidak berhak).
5. **Integrasi Public API:** Nager.Date (`date.nager.at`) dan Open-Meteo (`api.open-meteo.com`, koordinat Palu `-0.90, 119.87`) dipanggil dari sisi server dengan timeout + fallback (`available: false`) agar server tetap berjalan saat API eksternal gagal.

---

## Akun Uji

Gunakan `node buat-user.js` untuk membuat akun uji secara lokal (tanpa menyimpan password asli ke repository):

| Username | Role | Keterangan |
| :--- | :--- | :--- |
| `admin` | `admin` | Akses penuh `courses`, `tasks`, dan `DELETE` |
| `mahasiswa1` | `mahasiswa` | Akses baca dan kelola tugas milik sendiri |
| `mahasiswa2` | `mahasiswa` | Mahasiswa kedua untuk uji kepemilikan (`403`) |

---

## Struktur Folder

```text
Project-Final-API/
├── .github/workflows/ci.yml   # GitHub Actions CI (npm ci + npm test)
├── console/client.js          # Aplikasi client console (API key, login, token, 401/403)
├── data/
│   ├── courses.json           # Data mata kuliah TI Untad
│   ├── tasks.json             # Data tugas kuliah
│   └── users.example.json     # Contoh skema user (users.json di-gitignore)
├── docs/openapi.yaml          # Spesifikasi OpenAPI 3.0.3 (/v1 & /v2)
├── postman/
│   ├── collection.json        # Koleksi uji Postman (Positif & Negatif)
│   └── environment.json       # Template environment Postman
├── src/
│   ├── access.js              # Matriks izin role per endpoint & metode
│   ├── auth.js                # scrypt password hash, JWT HS256, timingSafeEqual API key
│   ├── external.js            # Integrasi Nager.Date & Open-Meteo Palu dengan fallback
│   ├── graphql.js             # Schema & resolver GraphQL (query, related data, mutation)
│   ├── http-utils.js          # Helper send() dan readBody()
│   ├── middleware.js          # Pemeriksaan API key, Bearer token, dan role
│   ├── router.js              # Router manual dengan penanganan 404 & 405 Allow
│   ├── routes.js              # Pendaftaran seluruh endpoint (/v1, /v2, /graphql)
│   ├── store.js               # Baca/tulis berkas JSON di data/
│   ├── task-service.js        # Layanan pembuatan task bersama untuk REST dan GraphQL
│   ├── validate.js            # Validasi input & relasi courseId bersama REST & GraphQL
│   ├── versions.js            # toV1, toV2Task, wrapV2, dan header Sunset/Deprecation/Link
│   └── handlers/
│       ├── auth.js            # Handler POST /v2/auth/login
│       ├── courses.js         # Handler CRUD /v2/courses
│       └── tasks.js           # Handler CRUD /v1 & /v2 tasks serta deadline-info
├── test/                      # Unit & integration test (node --test)
├── .env.example               # Template environment variables
├── .gitignore
├── buat-user.js               # Utilitas CLI pembuat user dengan password ter-hash
├── package.json
├── README.md
└── server.js                  # Entry point HTTP server
```
