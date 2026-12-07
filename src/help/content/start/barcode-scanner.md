---
title: Use a barcode scanner
summary: Which scanner works, how to test it, how to scan with a phone's camera instead, and every screen where you can scan instead of typing.
for: Everyone
minutes: 3
app: /dashboard
appLabel: ScaleEzy
keywords: barcode scanner scan gun usb bluetooth qr code label tag reader not working enter hardware camera phone scanning sku
---

A barcode scanner saves typing. Point it at a price tag or a shelf label, and the code appears in the box on your screen as if you typed it.

Billing at the counter is done on the ScaleEzy POS till, which scans price tags itself; see [Connect your POS till](/help/settings/pos-billing-counter). This page is about scanning in Inventory.

## Which scanner works

- A **USB** or **Bluetooth** scanner that **types like a keyboard**. Most shop scanners work this way. No app or driver is needed.
- It must press **Enter** at the end of each scan. Most scanners do this already.
- Price tags have an ordinary line barcode. **Shelf labels have a QR code**, so if you use shelves, buy a scanner that reads QR codes too (often called a *2D* scanner).

:::tip No scanner?
A phone or tablet can scan with its own camera. See [Scan with a phone or tablet camera](#scan-with-a-phone-or-tablet-camera) below.
:::

## 1. Test your scanner

1. Plug in the scanner, or pair it by Bluetooth like a keyboard.
2. Open **Notepad** (or any place you can type).
3. Scan a price tag.

The number should appear and the cursor should jump to the next line. That jump is the **Enter**. If the number appears but the cursor stays on the same line, the scanner is not sending Enter. Set it up with the setup barcodes in the scanner's own booklet.

## 2. Click in the box, then scan

The scanner types wherever the cursor is. So the box must be **active** first: click in it. On the **Shelves** screens the cursor is already in the box when the screen opens.

## Where you can scan

| Screen | Box | What a scan does |
|---|---|---|
| **Top of every screen** | **Search customers, bills, products...** | Opens that item. On a phone, tap the 🔍 at the top first. |
| **Stock count** (while counting) | **Scan barcode or search SKU...** | Finds the item and puts the cursor in its count box. Type how many you counted. |
| **Shelves → Where is it?** | **Scan a tag or shelf label, or type saree, SKU, colour…** | A price tag shows where that item is. A shelf label shows what is on that shelf. |
| **Shelves → Put away** | **Scan the tag or filter…**, then **Scan the shelf label — it saves straight away** | Scan the item, then the shelf. It saves at once. |
| **Shelves → Move** | **Scan the shelf label the pieces are on**, then **Scan the shelf label — it moves straight away** | Scan the shelf, click the item, then scan the new shelf. |
| **Shelves → Pick** | **Scan the item** | Each scan picks one piece. |
| **Shelves → Count** | **Scan the shelf label**, then **Scan a tag — each scan counts one** | Scan the shelf, then every piece on it. Press **Save count** at the end. |

The picture below shows the search at the top of the screen, on a computer.

Typing shows suggestions as you go: customers, bills, suppliers and products. Part of a phone number is enough, for example 98480. Use the arrow keys and Enter, or tap one.

![The Dashboard. The search box at the top, Search customers, bills, products..., is marked 1.](2-top-search.webp "Nothing found shows a message and keeps the code in the box.")

## Scan with a phone or tablet camera

Any phone or tablet can scan barcodes and shelf QR codes with its camera, iPhone and Android alike. A laptop with a camera can too.

1. At the top of the screen, tap [[1]] the 🔍 **Search or scan a barcode** button.

![A phone. The search button at the top is marked 1.](3-phone-search-phone.webp "On a computer, the scan button is inside the search box instead.")

2. [[1]] Type a name or code, or tap [[2]] **Scan**.

![The search panel on a phone. The box is marked 1 and Scan is marked 2.](4-phone-scan-phone.webp "Close it with the cross.")

3. The first time, your phone asks to use the camera. Tap **Allow**.
4. Point the camera at the barcode or the shelf label. It finds the item by itself.

On the **Shelves** screens, every scan box has its own camera button: tap [[1]] the 📷 at the end of the box.

![A shelf scan box. The camera button at its right end is marked 1.](5-shelf-camera.webp "A scanner still works in the same box.")

:::warning Two boxes that do not use Enter
- The search on the **Inventory** screen only filters the list. Clear the box before the next scan, or the two codes join together.
- **Add Item to PO** in a purchase order finds the item, but you still click it in the list.
:::

## Where barcodes come from

- **Price tags**: ScaleEzy makes a barcode for every size and colour. Print the labels from the product's **Variants** tab. See [Sizes, colours and barcodes](/help/products/variants-and-barcodes).
- **Shelf labels**: print them in **Shelves → Racks & shelves**. See [Set up racks and print labels](/help/shelves/set-up-racks).

## Common problems

:::faq The camera does not open
Your phone was told not to let ScaleEzy use the camera. Tap the **lock** next to the address at the top of the browser, then **Permissions** (or **Site settings**), set **Camera** to **Allow**, and open the page again. If the browser still cannot open the camera, type the code instead.
:::

:::faq I scan and nothing happens
Click in the box first, then scan again. The scanner types where the cursor is. If you are in the **Inventory** search or **Add Item to PO**, that is normal: those boxes do not act on Enter.
:::

:::faq The code appears but nothing is found or added
The scanner may not be sending **Enter**. Test it in Notepad (step 1). If the code has joined onto an old one, clear the box and scan again.
:::

:::faq A shelf label says it is in another location
That shelf belongs to a different store. Switch to that store at the top of the screen, or use [Move stock](/help/transfers/transfers) to move it there.
:::

:::faq The scanner reads price tags but not shelf labels
Shelf labels use a QR code. Your scanner reads only line barcodes. Use a scanner that reads QR codes, or type the shelf address instead, for example *FLOOR-C1-1*.
:::
