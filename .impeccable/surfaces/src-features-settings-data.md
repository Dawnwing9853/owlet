# ตั้งค่า › ข้อมูล, and sharing a saved bill (src/features/settings)

Brief approved by the owner on 2026-12-01 (P5). The behaviour is in docs/SPEC.md, "Sharing" and "Storage & backup".

- Job: never lose the bills; get a bill into a LINE chat in one tap.
- ข้อมูล is the third sub-tab: ส่งออกไฟล์ (primary), a line saying when the last backup was, นำเข้าไฟล์ (secondary) that opens a bottom sheet.
- The import sheet is the only place that destroys data, so it says so in plain words, shows what is in the file against what is on the phone, offers "ส่งออกของตอนนี้ก่อน", and puts focus on ยกเลิก. A file with any bad record is refused whole and the sheet lists the records.
- The backup reminder is a quiet bordered strip at the top of ยอดค้าง with two buttons (สำรองเลย, เตือนพรุ่งนี้). It turns into a one-line confirmation after saving.
- Sharing: three plain buttons under the opened receipt (คัดลอกข้อความ, ส่งทาง LINE, แชร์รูป). The shared picture is the thermal receipt as it is on screen.
- Nothing new in the visual system.
