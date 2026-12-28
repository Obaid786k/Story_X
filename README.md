# कहानी घर: story team app

Team ke liye kahaniyan padhne, badalne aur note lagane ka app. Ek hi app me jitni chaho utni kahaniyan.
Next.js 16, React 19, TypeScript, MongoDB. Mobile, tablet aur laptop ke liye alag layout, aur PWA.

## 1. Turant dekhna hai (bina database URL ke)

Node.js 20.9 ya usse naya chahiye.

```bash
npm install
npm run demo
```

http://localhost:3000 kholo. Login: `admin` / `deewangi123` (members: `neha`, `rohit`, password wahi).
Pehli baar MongoDB ka program download hota hai, isliye thoda time lagega.
Demo me do kahaniyan hain: "दीवानगी" poori team ko dikhti hai, "आखिरी ट्रेन" sirf `neha` aur admin ko.
Demo ka data sirf memory me hota hai, band karte hi mit jata hai.

## 2. Asli database

1. [MongoDB Atlas](https://www.mongodb.com/atlas) par free cluster banao. Region me Mumbai dikhe to wahi chuno.
2. **Database Access**: ek user aur password banao.
3. **Network Access**: `0.0.0.0/0` allow karo. Vercel ka IP badalta rehta hai, isliye ye zaroori hai. Database user ka password lamba rakhna.
4. **Connect > Drivers** se URL copy karo.

## 3. Environment variables

`.env.example` ko copy karke `.env.local` banao aur ye bharo:

| Naam | Kya hai |
| --- | --- |
| `MONGODB_URI` | Atlas wala URL |
| `MONGODB_DB` | Database ka naam (default `deewangi`) |
| `SESSION_SECRET` | 32+ akshar ka random text: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ADMIN_USERNAME` | Pehle admin ka username (a-z, 0-9) |
| `ADMIN_PASSWORD` | Pehle admin ka password (kam se kam 8 akshar) |
| `NEXT_PUBLIC_APP_NAME` | Chaho to: app ka naam (default `कहानी घर`) |

Local par chalane ke liye: `npm run dev`

## 4. Vercel par deploy

1. Project ko GitHub ke **private** repo me push karo. (`.env.local` push nahi hoga, `.gitignore` me hai.)
2. Vercel > Add New > Project > repo import karo.
3. Environment Variables me upar wali pehli paanch values daalo, phir Deploy.
4. App kholo aur `ADMIN_USERNAME` / `ADMIN_PASSWORD` se login karo. Admin account usi waqt ban jata hai.
5. Login ke baad Vercel se `ADMIN_PASSWORD` hata sakte ho. Admin ban jane ke baad iska kaam khatam hai.

`vercel.json` me region Mumbai (`bom1`) set hai. Database kisi aur region me ho to ise uske paas wala kar dena.

## 5. Kahani aur team daalna

- **Stories > New story** (ya **Admin > Stories**): nayi kahani banao: naam, chhoti line, cover ka rang, aur kise dikhe (poori team ya chune hue log). Backup bhi yahin se.
- **Admin > Episodes**: upar se kahani chuno. `.txt`, `.md`, `.docx` files ek saath chuno, ya text paste karo. `part 18.txt` jaise naam se number apne aap lagta hai. Jo number pehle se hai, uska text badal jata hai aur notes bane rehte hain.
- **Admin > Team**: naam aur username daalo, login copy karke WhatsApp par bhej do.

## Kaun kya kar sakta hai

| Kaam | Member | Admin |
| --- | --- | --- |
| Padhna, paragraph badalna/jodna/hatana, purana wapas lana | haan | haan |
| Note lagana, jawab dena, hal karna | haan | haan |
| Title aur status badalna | haan | haan |
| Dusre ka note badalna ya hatana | nahi | haan |
| Kahani banana, badalna, hatana, kise dikhe ye chunna | nahi | haan |
| Episode upload karna, hatana, number badalna | nahi | haan |
| Team aur password sambhalna, backup | nahi | haan |

## Jaan lene layak baatein

- **Kai kahaniyan:** har kahani ke apne episodes, notes, history aur team hoti hai. Jise kahani nahi dikhani, use uska kuch bhi nahi milta. Admin ko sab dikhti hain.
- **Purane version se aa rahe ho:** pehli baar chalte hi purane episodes ek kahani ke andar apne aap chale jate hain.
- **Do log ek saath:** save paragraph ke hisaab se hota hai. Alag paragraph par sab ka kaam bachta hai. Same paragraph par dusre ko dono version dikhte hain aur wo chunta hai.
- **Live update:** har 5 se 15 second me. Google Docs jaisa akshar-dar-akshar nahi hai.
- **History:** har badlav yahan rehta hai, purana kabhi bhi wapas aa sakta hai.
- **Offline:** padh sakte ho, badal nahi sakte. Logout par device se kahani mit jati hai.
- **Password bhool gaye:** Admin > Team se naya banta hai (email nahi jata). Do admin rakhna, taaki ek bhoole to dusra khol sake.
- **Laptop shortcuts (Edit mode):** J/K agla-pichhla, E edit, N note, Ctrl+Enter save, Esc band.

## Code kahan hai

```
src/app/(app)/        pages: sari kahaniyan, story, read, notes, activity, me, admin
src/app/api/          backend routes
src/components/       screens; reader/ me padhna-likhna, admin/ me admin panel
src/lib/server/       database, login, episode ka logic
src/lib/labels.ts     status, note ke prakar, history ke naam
src/styles/base.css   rang, font size, teeno theme
public/sw.js          offline
```

App ka naam `NEXT_PUBLIC_APP_NAME` se badalta hai. Icons `public/icons` me hain. Cover ke rang `src/lib/labels.ts` aur `src/styles/base.css` me.
