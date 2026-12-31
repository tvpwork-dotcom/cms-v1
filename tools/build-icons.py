"""สร้าง frontend/assets/js/icons.js และฟอนต์ไอคอนเฉพาะตัวที่ใช้
ใช้: pip install fonttools brotli pyyaml แล้วรัน python3 tools/build-icons.py (ต้องมี node_modules)
เพิ่มไอคอน: ใส่ ชื่อใน Font Awesome:คำไทย ในหมวดด้านล่าง ห้ามเอาตัวเดิมออก เพราะเว็บหรือเมนูอาจใช้อยู่"""
import json, os, re, subprocess, yaml
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FA = os.path.join(ROOT, 'node_modules/@fortawesome/fontawesome-free')
GROUPS = [
 ('การแพทย์', 'hospital', 'hospital:โรงพยาบาล stethoscope:หูฟังแพทย์ตรวจ heart-pulse:หัวใจชีพจร user-doctor:แพทย์หมอ user-nurse:พยาบาล pills:ยาเม็ด capsules:แคปซูลยา prescription-bottle-medical:ขวดยา syringe:เข็มฉีดยาวัคซีน vial:หลอดเลือดแล็บ vials:หลอดทดลองแล็บ microscope:กล้องจุลทรรศน์แล็บ flask:ห้องทดลองวิจัย dna:ดีเอ็นเอพันธุกรรม truck-medical:รถพยาบาลฉุกเฉิน bed-pulse:ผู้ป่วยในเตียง bed:เตียงนอน house-medical:รพ.สต.อนามัย kit-medical:ปฐมพยาบาล briefcase-medical:กระเป๋าแพทย์ notes-medical:เวชระเบียน file-medical:แฟ้มผู้ป่วย x-ray:เอกซเรย์ droplet:เลือดหยดน้ำ bandage:พลาสเตอร์แผล crutch:ไม้ค้ำกายภาพ wheelchair:รถเข็นผู้พิการ thermometer:ไข้อุณหภูมิ staff-snake:สัญลักษณ์แพทย์ square-h:ป้ายโรงพยาบาล'),
 ('สุขภาพและโรค', 'heart', 'heart:หัวใจรัก lungs:ปอดวัณโรค brain:สมองสุขภาพจิต tooth:ฟันทันตกรรม eye:ตาการมองเห็น ear-listen:หูการได้ยิน bone:กระดูก weight-scale:น้ำหนักเครื่องชั่ง virus:ไวรัสโควิด bacteria:แบคทีเรียเชื้อโรค disease:โรคมะเร็ง mosquito:ยุงไข้เลือดออก head-side-mask:หน้ากากอนามัย hands-bubbles:ล้างมือ pump-soap:สบู่เจล shield-virus:ป้องกันโรคภูมิคุ้มกัน ribbon:โบว์รณรงค์มะเร็ง smoking:บุหรี่ ban-smoking:เลิกบุหรี่ wine-bottle:สุราแอลกอฮอล์ person-running:วิ่งออกกำลังกาย dumbbell:ยกน้ำหนักฟิตเนส bicycle:จักรยาน spa:แพทย์แผนไทยสมุนไพร leaf:ใบไม้สมุนไพร utensils:อาหารโภชนาการ apple-whole:ผลไม้โภชนาการ carrot:ผัก'),
 ('คนและชุมชน', 'users', 'user:คนผู้ใช้ users:กลุ่มคน people-group:ประชากรชุมชน children:เด็กนักเรียน child:เด็ก baby:ทารก baby-carriage:รถเข็นเด็ก person-pregnant:หญิงตั้งครรภ์ฝากครรภ์ person-breastfeeding:ให้นมแม่ person:ผู้ชาย person-dress:ผู้หญิง person-cane:ผู้สูงอายุ people-roof:ครอบครัวครัวเรือน hands-holding-child:ดูแลเด็ก hand-holding-heart:ดูแลช่วยเหลือ handshake:ร่วมมือเครือข่าย hands-praying:ไหว้ศาสนา user-group:เพื่อนทีม user-shield:ผู้ดูแลสิทธิ์ user-tie:ผู้บริหาร user-graduate:บัณฑิตฝึกอบรม id-card:บัตรประชาชน address-book:สมุดรายชื่อ venus-mars:เพศ'),
 ('การเงินและสิทธิ', 'money', 'file-invoice-dollar:ชดเชยใบแจ้งหนี้การเงิน money-bill-wave:ธนบัตรเงิน coins:เหรียญเงิน sack-dollar:ถุงเงินงบประมาณ hand-holding-dollar:รับเงินกองทุน wallet:กระเป๋าเงิน piggy-bank:ออมเงิน credit-card:บัตรเครดิต receipt:ใบเสร็จ calculator:เครื่องคิดเลขคำนวณ cash-register:เก็บเงิน building-columns:ธนาคารราชการ scale-balanced:ตาชั่งกฎหมาย percent:ร้อยละ tags:ป้ายราคา cart-shopping:จัดซื้อตะกร้า file-contract:สัญญา file-signature:ลงนาม stamp:ตราประทับ umbrella:ประกันสิทธิ gavel:กฎหมายตัดสิน'),
 ('ข้อมูลและรายงาน', 'chart', 'chart-pie:กราฟวงกลม chart-line:กราฟเส้นแนวโน้ม chart-column:กราฟแท่ง chart-bar:กราฟแท่งนอน chart-area:กราฟพื้นที่ chart-simple:กราฟสรุป arrow-trend-up:เพิ่มขึ้น arrow-trend-down:ลดลง gauge-high:มาตรวัดแดชบอร์ด bullseye:เป้าหมาย trophy:รางวัล ranking-star:อันดับ medal:เหรียญรางวัล table:ตาราง table-columns:แท็บคอลัมน์ list:รายการ list-check:รายการตรวจ database:ฐานข้อมูล server:เซิร์ฟเวอร์ filter:ตัวกรอง magnifying-glass-chart:วิเคราะห์ diagram-project:แผนผังโครงการ sitemap:โครงสร้างองค์กร layer-group:ชั้นข้อมูล file-excel:เอ็กเซล file-pdf:พีดีเอฟ file-export:ส่งออก file-import:นำเข้า'),
 ('งานและเอกสาร', 'clipboard', 'clipboard:คลิปบอร์ด clipboard-list:แบบฟอร์มรายการ clipboard-check:ตรวจสอบแล้ว file-lines:เอกสาร file-invoice:ใบรายการ folder:แฟ้ม folder-open:แฟ้มเปิด box-archive:คลังเก็บ briefcase:งานกระเป๋า calendar:ปฏิทิน calendar-check:นัดหมาย calendar-days:ปฏิทินวัน clock:เวลา hourglass-half:รอคอยระยะเวลา stopwatch:จับเวลา book:หนังสือ book-open:คู่มือ book-medical:หนังสือแพทย์ newspaper:ข่าว graduation-cap:การศึกษาอบรม chalkboard-user:สอนประชุม lightbulb:ความคิดนวัตกรรม pen-to-square:เขียนบันทึก print:พิมพ์ paperclip:แนบไฟล์ thumbtack:ปักหมุด signature:ลายเซ็น'),
 ('สถานที่และเดินทาง', 'map', 'map:แผนที่ location-dot:ตำแหน่งพิกัด map-location-dot:พื้นที่จุดบริการ globe:โลกเว็บ earth-asia:เอเชียประเทศ building:อาคาร city:เมือง house:บ้าน school:โรงเรียน shop:ร้านค้า warehouse:คลังพัสดุ industry:โรงงาน mountain-sun:ภูเขา mountain-city:อำเภอภูเขา tree:ต้นไม้ป่า water:น้ำ tent:เต็นท์หน่วยเคลื่อนที่ route:เส้นทาง road:ถนน car:รถยนต์ car-burst:อุบัติเหตุ motorcycle:มอเตอร์ไซค์ van-shuttle:รถตู้รับส่ง truck:รถบรรทุกขนส่ง bus:รถบัส helicopter:เฮลิคอปเตอร์ส่งต่อ plane:เครื่องบิน gas-pump:น้ำมัน'),
 ('เทคโนโลยีและสื่อสาร', 'laptop', 'laptop:คอมพิวเตอร์ laptop-medical:เทเลเมด desktop:จอคอม mobile-screen-button:มือถือ tablet-screen-button:แท็บเล็ต phone:โทรศัพท์ envelope:อีเมล comment:ข้อความ comments:สนทนา comment-medical:ปรึกษาแพทย์ bell:แจ้งเตือน bullhorn:ประชาสัมพันธ์ headset:ศูนย์บริการช่วยเหลือ video:วิดีโอ camera:กล้องถ่ายรูป image:รูปภาพ microphone:ไมโครโฟน wifi:ไวไฟ cloud:คลาวด์ link:ลิงก์ up-right-from-square:เปิดลิงก์ qrcode:คิวอาร์โค้ด robot:หุ่นยนต์เอไอ microchip:ชิป code:โค้ดโปรแกรม plug:เชื่อมต่อ network-wired:เครือข่าย share-nodes:แชร์'),
 ('ระบบและสัญลักษณ์', 'star', 'star:ดาว flag:ธงเป้าหมาย crown:มงกุฎ gem:เพชรคุณภาพ award:รางวัลมาตรฐาน certificate:ใบรับรอง gear:ตั้งค่า gears:ระบบงาน screwdriver-wrench:ซ่อมบำรุง toolbox:เครื่องมือ shield-halved:ความปลอดภัย lock:ล็อก key:กุญแจ circle-check:ผ่านเรียบร้อย circle-info:ข้อมูล circle-question:คำถาม triangle-exclamation:เตือนความเสี่ยง circle-exclamation:สำคัญ fire:ไฟ fire-extinguisher:ดับเพลิง bolt:ไฟฟ้าด่วน sun:แดด moon:กลางคืน cloud-rain:ฝน snowflake:เย็นหิมะ recycle:รีไซเคิลขยะ trash-can:ขยะ seedling:เกษตรต้นกล้า paw:สัตว์พิษสุนัขบ้า cow:ปศุสัตว์ fish:ปลา puzzle-piece:ส่วนเสริม rocket:เริ่มโครงการ palette:ศิลปะสี music:ดนตรี gift:ของขวัญ mug-hot:กาแฟพัก futbol:ฟุตบอลกีฬา'),
]
meta = yaml.load(open(FA + '/metadata/icons.yml'), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader))
ui = open(ROOT + '/frontend/assets/js/ui.js').read()
own = dict((n, c) for n, c in re.findall(r"(\w+): '([0-9a-f]{2,4})'", ui[ui.index('const FA = {'):ui.index('};', ui.index('const FA = {'))]))
by_code = {}
for n, c in own.items(): by_code.setdefault(c, n)
seen, out = set(), []
for title, face, items in GROUPS:
    rows = []
    for it in items.split():
        fa, th = it.split(':'); m = meta[fa]; code = m['unicode']
        assert 'solid' in m['styles'], fa + ' ไม่มีแบบ solid'
        name = by_code.get(code) or re.sub(r'-(\w)', lambda x: x.group(1).upper(), fa)[:20]
        if own.get(name, code) != code: name = 'fa' + name[0].upper() + name[1:]
        assert re.fullmatch(r'[a-zA-Z]{1,20}', name), 'ชื่อยาวหรือมีอักขระอื่น: ' + name
        assert name not in seen and own.get(name, code) == code, 'ชื่อซ้ำ: ' + name
        seen.add(name); rows.append([name, code, th])
    out.append([title, face, rows])
with open(ROOT + '/frontend/assets/js/icons.js', 'w') as f:
    f.write('/* สร้างจาก tools/build-icons.py ห้ามแก้ตรง: [หมวด, ไอคอนหมวด, [[ชื่อ, รหัสอักขระ, คำค้นไทย]]] */\nexport const ICON_GROUPS = [\n')
    f.write(',\n'.join('  ' + json.dumps(g, ensure_ascii=False, separators=(',', ':')) for g in out) + '\n];\n')
codes = set(own.values()) | {r[1] for g in out for r in g[2]}
font = ROOT + '/frontend/assets/fonts/fa-solid-900.woff2'
subprocess.run(['pyftsubset', FA + '/webfonts/fa-solid-900.woff2', '--unicodes=' + ','.join(sorted(codes)), '--flavor=woff2', '--output-file=' + font], check=True)
print(len(seen), 'ไอคอน', len(out), 'หมวด ฟอนต์', os.path.getsize(font), 'ไบต์')
