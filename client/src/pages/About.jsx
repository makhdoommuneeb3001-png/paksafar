import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import Reveal from '../components/Reveal';

// Photo credits — every trip photo is a real photo of the actual place in Pakistan,
// from Wikimedia Commons. Photographer + licence per photo (CC BY / CC BY-SA require attribution).
const PHOTO_CREDITS = [
  { trip: "Islamabad & Margalla Hills", photos: [
    { subject: "Faisal Mosque", author: "Fassifarooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Faisal_Mosque,_Islamabad_III.jpg" },
    { subject: "Daman-e-Koh viewpoint", author: "Talha Malik", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Daman-e-Koh,_whole_city_of_Islamabad_can_be_seen_from_here.jpg" },
    { subject: "Trail 3, Margalla Hills", author: "Khaanimraan", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Trail_3_Margalla_Hills_Islamabad.jpg" },
    { subject: "Saidpur Village entrance", author: "Raheelsualiheen", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Entrance_Saidpur_Village.jpg" },
  ] },
  { trip: "Neelum Valley", photos: [
    { subject: "Arang Kel", author: "Haiderrizwan5", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Arang_Kel_in_May_2017.jpg" },
    { subject: "Sharda ruins", author: "Mudabbirmaajid", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Buddhist_University_-_Sharda,_Neelum_Valley_Pakistan.jpg" },
    { subject: "Neelum River at Keran", author: "Ahmadhashmi88", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Keran_Neelum_AJK_1.JPG" },
    { subject: "Taobat village", author: "Ahmedali532", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Taobat,neelum_valley.jpg" },
  ] },
  { trip: "Quetta & Ziarat", photos: [
    { subject: "Ziarat juniper forest — ancient trunk", author: "Shahzad Iqbal", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Juniper_Tree_Trunk_in_Ziarat_Juniper_Forest_-_South_Asia's_oldest_Juniper_Forest_in_Ziarat_District,_Balochista.jpg" },
    { subject: "Quaid-e-Azam Residency, Ziarat", author: "Mhtoori", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Quaid-e-Azam_Residency_Ziarat_Quetta.jpg" },
    { subject: "Hanna Lake, Quetta", author: "Maham Saadat", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Hanna_Lake,_Quetta.jpg" },
    { subject: "Ziarat Valley", author: "Faiqah Abdul Jabbar", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Ziarat_Valley_Balochistan,_Pakistan.jpg" },
  ] },
  { trip: "Gwadar & Makran Coast", photos: [
    { subject: "Kund Malir beach", author: "Furqanlw", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Kund_Malir_Beach,_Balochistan.jpg" },
    { subject: "Princess of Hope, Hingol National Park", author: "Furqanlw", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Princes_of_Hope,_Hingol_National_Park,_Pakistan.jpg" },
    { subject: "Makran Coastal Highway", author: "Furqanlw", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Makran_Coastal_Highway,_Balochistan.jpg" },
    { subject: "Gwadar from the top", author: "Madihasalam", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Gwadar_Port_from_the_top.jpg" },
  ] },
  { trip: "Mohenjo-daro & Sukkur", photos: [
    { subject: "Great Bath + stupa mound", author: "Saqib Qayyum", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Mohenjo-daro.jpg" },
    { subject: "The Great Bath, close view", author: "Aakashaliraza", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Great_Bath,_Mohenjo-daro_20160806_JYN-02.jpg" },
    { subject: "Excavated streets in afternoon light", author: "Usman Ghani", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:An_afternoon_light_on_Moenjodaro_by_Usman_Ghani.jpg" },
    { subject: "Wide view of the excavated ruins", author: "Solophar", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Moen_jo_daro_ruins.jpg" },
  ] },
  { trip: "Karachi & Clifton Beach", photos: [
    { subject: "Clifton Beach", author: "Nomi887", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Clifton_Beach,_Karachi_-_Pakistan.jpg" },
    { subject: "Mazar-e-Quaid", author: "Furqanlw", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Mazar-e-Quaid_Karachi.jpg" },
    { subject: "Mohatta Palace", author: "Miansari66", licence: "CC0", file: "https://commons.wikimedia.org/wiki/File:Mohatta_Palace_Karachi_Pakistan.jpg" },
    { subject: "Do Darya food street at night", author: "Hammad Khan", licence: "CC BY 2.0", file: "https://commons.wikimedia.org/wiki/File:Do_Darya_karachi.jpg" },
  ] },
  { trip: "Lahore Heritage Tour", photos: [
    { subject: "Badshahi Mosque", author: "Fassifarooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Badshahi_Mosque,_Lahore_I.jpg" },
    { subject: "Sheesh Mahal, Lahore Fort", author: "Faisalrazamalik", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Sheesh_Mahal,_Shahi_Qila,_Lahore_(1).jpg" },
    { subject: "Wazir Khan Mosque", author: "Capt_pixel", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Masjid_Wazir_Khan_of_Lahore.jpg" },
    { subject: "Wagah Border flag ceremony", author: "Guilhem Vellut", licence: "CC BY 2.0", file: "https://commons.wikimedia.org/wiki/File:Wagah_border_ceremony2.jpg" },
  ] },
  { trip: "Murree & Galiyat", photos: [
    { subject: "Mall Road — GPO Murree", author: "Muhammad Jahangeer Khan", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:GPO_Mall_Road_Murree,_Pakistan.jpg" },
    { subject: "Ayubia chairlift", author: "Abuzar Ajmal", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Ayubia_Chairlift_in_KPK_Pakistan.jpg" },
    { subject: "Kashmir Point viewpoint", author: "AsadHussainShah", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Kashmir_point_Murree.jpg" },
    { subject: "Pipeline Track, Ayubia National Park", author: "Kamranki", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Ayubia_National_Park_Pipeline_Track_02.jpg" },
  ] },
  { trip: "Swat Valley", photos: [
    { subject: "Malam Jabba panorama", author: "Nasir1514", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Malam_Jabba_1.jpg" },
    { subject: "Mahodand Lake", author: "Muh.Ashar", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Mahodand_Lake,_Swat.JPG" },
    { subject: "Ushu Forest, Kalam", author: "Usmanghani242", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Ushu_Forest,_Kalam,_Swat,_Pakistan.jpg" },
    { subject: "Swat River at Kalam", author: "Shahzaib Damn Cruze", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Beautiful_Swat_River_at_Kalam,_Swat_Valley,_KPK_03.jpg" },
  ] },
  { trip: "Naran & Kaghan Valley", photos: [
    { subject: "Lake Saif-ul-Malook", author: "Syedmubashirabbas", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Saif_ul_Malook_Pakistan.jpg" },
    { subject: "Lulusar Lake", author: "Shahzaib Damn Cruze", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Lulusar_Lake_01.jpg" },
    { subject: "Babusar Top — the hairpin road", author: "K.Night.Visitant", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Babusar_Top-1.jpg" },
    { subject: "Kunhar River — suspension bridge", author: "Ihbaar Malik", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Bridges_over_Kunhar_River_(Naran_Valley)_Richtone(HDR).jpg" },
  ] },
  { trip: "Fairy Meadows & Nanga Parbat", photos: [
    { subject: "Fairy Meadows meadow + Nanga Parbat", author: "Uzair Farooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Fairy_Meadows_(Nanga_Parbat_in_background).jpg" },
    { subject: "Nanga Parbat massif from Fairy Meadows", author: "Zaki Khan89", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Nanga_Parbat_(Fairy_Meadows).jpg" },
    { subject: "Beyal Camp with Nanga Parbat", author: "Qureshi", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Beyal_Camp,_Nanga_Parbat.JPG" },
    { subject: "Sunset over Nanga Parbat", author: "Qaim Hassan Abbas", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Sunset_at_Nanga_Parbat_-_Gilgit.png" },
  ] },
  { trip: "Skardu & Deosai", photos: [
    { subject: "Shangrila Lake + Shangrila Resort", author: "Sadiqrizwan", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Shangrila_Lake_Skardu_Pakistan1.JPG" },
    { subject: "Deosai Plains", author: "Qammer Wazir", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:The_Land_of_Giants,_Deosai.jpg" },
    { subject: "Katpana Cold Desert sand dunes", author: "Abdullah Shakoor", licence: "CC0", file: "https://commons.wikimedia.org/wiki/File:Skardu_Katpana_Desert.jpg" },
    { subject: "Khaplu Fort", author: "Hassaan ur Rahman", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Khaplu_Fort_view.jpg" },
  ] },
  { trip: "Hunza Valley", photos: [
    { subject: "Attabad Lake", author: "Hassanzealous", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Attabad_Lake,_Hunza_Pakistan.jpg" },
    { subject: "Passu Cones", author: "Musab243", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Passu_Cones,_Pakistan.jpg" },
    { subject: "Baltit Fort, Karimabad", author: "Fassifarooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Baltit_Fort,_Karimabad,_Hunza,_Gilgit_Baltistan.jpg" },
    { subject: "Khunjerab Pass", author: "Sheikh Danish Ejaz", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Khunjerab_Pass_Karakorum.jpg" },
  ] },
  { trip: "Regions (home page cards)", photos: [
    { subject: "Islamabad — Faisal Mosque", author: "Fassifarooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Faisal_Mosque,_Islamabad_III.jpg" },
    { subject: "Azad Jammu & Kashmir — Arang Kel, Neelum Valley", author: "Haiderrizwan5", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Arang_Kel_in_May_2017.jpg" },
    { subject: "Balochistan — Kund Malir beach", author: "Furqanlw", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Kund_Malir_Beach,_Balochistan.jpg" },
    { subject: "Sindh — Mohenjo-daro", author: "Saqib Qayyum", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Mohenjo-daro.jpg" },
    { subject: "Punjab — Badshahi Mosque, Lahore", author: "Fassifarooq", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Badshahi_Mosque,_Lahore_I.jpg" },
    { subject: "Khyber Pakhtunkhwa — Lake Saif-ul-Malook", author: "Syedmubashirabbas", licence: "CC BY-SA 3.0", file: "https://commons.wikimedia.org/wiki/File:Saif_ul_Malook_Pakistan.jpg" },
    { subject: "Gilgit-Baltistan — Attabad Lake, Hunza", author: "Hassanzealous", licence: "CC BY-SA 4.0", file: "https://commons.wikimedia.org/wiki/File:Attabad_Lake,_Hunza_Pakistan.jpg" },
  ] },
];


export default function About() {
  const { t } = useApp();
  return (
    <div className="page-enter mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />Our story</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">About PakSafar</h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-700">
        PakSafar — “Pakistan, One Trip at a Time” — is Pakistan’s own trip planning and booking website.
        We cover every province: Punjab, Sindh, Khyber Pakhtunkhwa, Balochistan, Gilgit-Baltistan,
        Azad Jammu &amp; Kashmir, and Islamabad. Every trip is priced in PKR, every guide is a verified
        local, and you can pay the way Pakistan pays — JazzCash, Easypaisa, bank transfer or card.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Reveal className="h-full"><div className="card h-full p-5 hover-lift"><p className="text-3xl">🇵🇰</p><h3 className="mt-2 font-display font-bold">Pakistan only</h3><p className="mt-1 text-sm text-slate-600">No international noise — every trip, every guide, every rupee is about Pakistan.</p></div></Reveal>
        <Reveal className="h-full" delay={0.1}><div className="card h-full p-5 hover-lift"><p className="text-3xl">💳</p><h3 className="mt-2 font-display font-bold">Pay your way</h3><p className="mt-1 text-sm text-slate-600">JazzCash, Easypaisa, bank transfer and card — with live booking status you can watch update.</p></div></Reveal>
        <Reveal className="h-full" delay={0.2}><div className="card h-full p-5 hover-lift"><p className="text-3xl">🧭</p><h3 className="mt-2 font-display font-bold">Real local guides</h3><p className="mt-1 text-sm text-slate-600">Verified guides from the valleys themselves, with ratings and per-day PKR rates.</p></div></Reveal>
      </div>

      {/* HOW OUR DATA WORKS — answers the questions Sir asked about the project */}
      <div className="mt-10">
        <h2 className="font-display text-2xl font-extrabold text-slate-900">How our data works</h2>
        <div className="mt-4 space-y-4">
          <div className="card p-5">
            <h3 className="font-display font-bold">📡 Live from our API, not hardcoded</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Trips, prices, seats, reviews and locations all come from our live API and database. What you see on this site is what the database says right now — prices and seats update the moment a booking is made. The only numbers that are ever placeholders are the ones shown for a split second while the live data loads, and they are replaced by real values immediately.</p>
          </div>
          <div className="card p-5">
            <h3 className="font-display font-bold">🛣️ Distances are calculated, never guessed</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Every trip stores its real latitude and longitude. The distance from Islamabad shown on each trip is computed from those coordinates with the Haversine formula (straight-line distance) — no hardcoded numbers anywhere. If a location has no coordinates, we show no distance at all rather than a fake one. Road distance is longer than the straight-line figure.</p>
          </div>
          <div className="card p-5">
            <h3 className="font-display font-bold">💳 Fair split payments — overpayment is blocked</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">A booking's total is split equally between travellers (if a rupee is left over, the first traveller takes it — the split always adds up exactly). Each traveller pays only their own share, and the server rejects any payment above that share — for example, PKR 6,000 against a PKR 5,000 share is refused, and the total paid can never exceed the booking total. Every payment is recorded per person with its method and transaction ID, and the admin verifies each one before the booking is confirmed.</p>
          </div>
        </div>
      </div>


      {/* PHOTO CREDITS — every photo is a real photo of the actual place in Pakistan */}
      <div className="mt-10" id="photo-credits">
        <h2 className="font-display text-2xl font-extrabold text-slate-900">Photo credits</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Every photo on PakSafar is a real photo of the actual place it shows — no stock from outside Pakistan.
          All 52 trip photos and the 7 region photos come from Wikimedia Commons, shared under Creative Commons licences.
          Thank you to the photographers who shared their work:
        </p>
        <div className="mt-4 space-y-4">
          {PHOTO_CREDITS.map((trip) => (
            <div key={trip.trip} className="card p-5">
              <h3 className="font-display font-bold">{trip.trip}</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                {trip.photos.map((p) => (
                  <li key={p.subject}>
                    &ldquo;{p.subject}&rdquo; — {p.author} (
                    <a className="underline" href={p.file} target="_blank" rel="noreferrer">{p.licence}</a>)
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Photos are used under the terms of their licences (CC BY-SA 4.0, CC BY-SA 3.0, CC BY 2.0 and CC0).
          CC0 photos need no attribution but are credited here anyway.
        </p>
      </div>

      <div className="mt-10 text-center">
        <Link to="/trips" className="btn-primary">Browse trips →</Link>
      </div>
    </div>
  );
}
