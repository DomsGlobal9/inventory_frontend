---
title: Import products from a sheet
summary: Add many products at once from an Excel or CSV file. ScaleEzy shows you what will happen before anything is saved.
for: Owners, admins and inventory managers
minutes: 5
app: /products
appLabel: Products
keywords: import excel csv xlsx sheet spreadsheet bulk upload many products template catalogue productkey productcode
---

Use this when you have many products to add, for example your whole catalogue from Excel. Each row of the sheet is one variant: one colour and size of a product.

## 1. Open Import Products & Photos

1. In the menu on the left, click [[1]] **Products**.
2. At the top, click [[2]] **Import Products & Photos**. The same button adds photos alone to products you already have, see [Add photos for many products at once](/help/products/photos#add-photos-for-many-products-at-once).

![The Products screen. Products is marked 1 in the menu and the Import Products & Photos button is marked 2.](1-open.webp "Import Products & Photos is under the page title, next to Import Updates.")

## 2. Download the template and fill it in

1. Click [[1]] **Download template**. You get a file called *product-import-template.csv*. Open it in Excel or Google Sheets.
2. The template already has three example rows. Replace them with your own products. Keep the first row (the column names) as it is.
3. Save the file as **.xlsx** or **.csv**.
4. Back in ScaleEzy, drag the file onto the box [[2]] **Drop your sheet, your photo folder, or both**, or press **Choose a sheet** and choose your file.

![The Import products & photos window. Download template is marked 1 and the drop box is marked 2.](2-template-and-file.webp "Nothing is saved until you press the import button.")

### What goes in each column

| Column | What to type |
|---|---|
| **ProductKey** | A short name you make up, for example *kanchi-silk*. Give every row of the same product the same key. It is only used to group the rows. |
| **Title** | The product name. Needed once for each new product. |
| **Category** | WOMEN, MEN, KIDS or UNISEX. Needed for each new product. |
| **DressType**, **Fabric**, **Brand** | Optional. |
| **BasePrice** | The selling price. Needed for each new product. |
| **Size**, **Color** | Each row needs at least a size or a colour. For a saree use *Free Size*. |
| **Quantity** | How many pieces you have now. Whole numbers only. It goes into one store, see *Check which store got the stock* below. |
| **CostPrice** | What one piece cost you. |
| **SellingPrice** | Only if this colour or size sells at a different price from BasePrice. |
| **ReorderLevel** | Warn me when stock falls to this number. |
| **SKU** | Leave empty. ScaleEzy makes one. |
| **Photos** | Optional. The file names of the photos, with commas between them, for example *kanchi-red-1.jpg, kanchi-red-2.jpg*. Drop the photo folder with the sheet. A web link starting with *https* works too. See *Add the photos in the same go* below. |
| **ProductCode** | Leave empty for new products. To add sizes and colours to a product you already have, or to change their prices, type its product code here (for example *PRD-000012*, shown under the product name). |

:::tip An empty cell changes nothing
If you leave a cell empty, ScaleEzy leaves that detail as it is.
:::

:::note What a product code can change
For a product you already have, the import changes only three things of each size and colour: **SellingPrice**, **CostPrice** and **ReorderLevel**. It also adds any new size or colour, with its **Quantity**.

**Title**, **BasePrice**, **Category**, **DressType**, **Fabric** and **Brand** stay as they were, even if you type something new. The **Quantity** of a size or colour you already have is ignored. To change that stock, use [Change stock or reorder levels in bulk](/help/products/bulk-updates).
:::

## Add the photos in the same go

Put the photos in one folder on your computer. In the **Photos** column, type the names of the photos for that row.

| In the sheet | Where the photos go |
|---|---|
| A row with a colour | That colour, on every size of it. Name them once, on any one row of that colour. |
| A product with no colours | The whole product, on every size. |
| The first photo | The main photo, when the product has none yet. |
| The order you type | The order customers see. |

Up to 10 names fit on one row, and 20 photos on one colour. Capital or small letters in the names do not matter. JPG, PNG and WebP photos work.

1. Drop the sheet **and** the photo folder on the box together. Or drop the sheet first, then press **Add the photo folder** (or **Choose photos**).
2. The preview says, for example, *All 5 photos named in your sheet are here*. If some are missing, it lists them. You can still import, and add those later on the product's **Images** tab.
3. After you press **Import**, the photos upload by themselves, each with its own result.

:::note What happens to each photo
- A big photo is made smaller before it goes up. Photos up to 15 MB are fine.
- A phone photo that was saved sideways is turned the right way up.
- An iPhone **HEIC** photo works only where the browser can open it (Safari). Elsewhere, save it as a JPEG first: on the iPhone, **Settings > Camera > Formats > Most Compatible**.
- A file that is not really a photo (empty or damaged) is skipped, and named on the screen.
- A photo that is already on the product is skipped, so importing the same sheet twice never adds it twice.
:::

:::tip Change products you already have
Press **Download your products to edit**. You get all your products in the same layout, with **ProductCode** and **SKU** filled in. Change prices or add photo names, then import the file back. Cloth sold by the metre shows its price per metre.
:::

## 3. Check what will happen

ScaleEzy reads the file and shows you what it will do. Nothing is saved yet.

1. [[1]] **New** shows how many new variants and products will be added. **Update** counts sizes and colours you already have whose selling price, cost or reorder level will change. **Unchanged** counts the ones that stay the same.
2. [[2]] **Worth checking** lists things you should read. **Must be fixed** (in red) lists mistakes. The row number tells you which line of your sheet to fix.
3. When there are warnings, read them and tick [[3]] **I have read the warnings above and want to import anyway.**

![The preview. New shows 3 variants and 2 products, marked 1. The warning list is marked 2 and the tick box 3.](3-check-the-preview.webp "New products always arrive as drafts, so you can add their photos before customers see them.")

:::note Something must be fixed?
Fix the rows in your sheet, save it, and press **Choose another file** to load it again.
:::

## 4. Import

Click [[1]] **Import 3 variants**. The number is how many variants will be added or changed.

![The import button, marked 1, after the warnings box is ticked.](4-import.webp "It takes a few seconds for a big file.")

A message like *Imported 2 products and 3 variants* shows at the bottom of the screen.

## 5. Find your new products

New products are **drafts**. At the top of **Products**, choose **Drafts only** to see them. [[1]] Your imported products are in the list.

![The Products list filtered to Drafts only, with Printed Cotton Kurti and Chanderi Cotton Saree marked 1.](5-drafts.webp "Status DRAFT: not on sale yet.")

Next: publish them. The photos named in the sheet are already on them, and for sarees, lehengas, anarkalis, shararas and kurtis the three catalog views start by themselves. See [Add photos for many products at once](/help/products/photos#add-photos-for-many-products-at-once) and [Publish, archive and delete](/help/products/publish-archive-delete).

:::warning Check which store got the stock
Imported stock goes into **one** location: the active store whose code comes first in A to Z order. It does not use the store chosen at the top of the screen. In a shop with *GODOWN* and *MAIN*, the stock goes to the Godown. Check in **Inventory**, and use [Move stock](/help/transfers/transfers) to move it if needed.
:::

## Add many products from photos

No sheet? Photograph your pieces, then fill a quick table. In **Import Products & Photos**, press **Add many products**.

**Step 1: Drop the photos.** Drop a folder or photos on the box, or press **Choose a folder** or **Choose photos**. ScaleEzy puts them into products.

:::tip Best: a folder for each product
Make one folder for each product, named the way customers should see it. Inside it, make one folder for each colour, with that colour's photos. Then drop the folder that holds them all.

```
New stock/
  Kanchi Silk Saree - 12500/
    Red/     1.jpg  2.jpg
    Green/   1.jpg
  Cotton Kurti/
    front.jpg  back.jpg
```

| In the folders | What you get |
|---|---|
| A product folder | One product, named from the folder |
| A price at the end of its name, like *- 12500* or *₹12,500* | The price is filled in |
| A colour folder inside it | One colour, with its own photos |
| Photos straight in the product folder | A product with no colours, or photos for every colour |

Each colour takes up to 10 photos. Add more on the product's **Images** tab later.
:::

Without folders:

- Photos named alike, like *kanchi-red-1.jpg* and *kanchi-red-2.jpg*, become one product. A colour in the name is filled in for you.
- Camera photos, like *IMG_2041.jpg*, are grouped by the time you took them. A gap of more than a minute starts the next piece.
- Wrong group? Drag a photo onto another product, or press **Move** on it.
- A file that is not a photo, or is empty or damaged, is left out at once and named on the screen.

**Step 2: Fill the table.** One row is one product.

| To do this | Do this |
|---|---|
| Fill many rows at once | Tick the rows, choose under **Same for all**, and press **Fill**. |
| Copy a value to the rows below | Click in the box and press the small arrow on its corner. |
| Type many names and prices | Paste rows from Excel, or lines from WhatsApp like *Kanchi silk saree, ₹12,500*, into a **Name** box. |
| Several sizes | Type them in **Sizes** with commas: *S, M, L*. Empty means Free Size. |

**Step 3: Check each one, then add.** Press **Next: check them**. You see every product as it will be, and what will happen to it, for example *Goes on sale with 2 photos* or *Stays a draft: it has no photo yet*. Press **Change** on one to fix it in the table.

- A product with the same name as one you already have is marked *Looks like one you have* and skipped. Press **Add anyway** if it really is a new one.
- Choose **Save as drafts** or **Publish now**, then press **Add**. The photos upload by themselves.
- For a saree, lehenga, anarkali, sharara or kurti with a colour, the three catalog views start by themselves.

## Common problems

:::faq "This file creates new products. You do not have permission to add products."
Your role cannot add products. Only the owner, an admin or an inventory manager can. The same kind of message appears for prices (*This file sets selling prices*) and costs (*This file sets cost prices*).
:::

:::faq "…already exists, so its Quantity is ignored"
The row is for a variant you already have. Importing again never adds the stock twice. To change stock of items you already have, use [Change stock or reorder levels in bulk](/help/products/bulk-updates).
:::

:::faq "You already have a product called …"
A product with this name already exists, so the file would add a second one. To add sizes and colours to the one you have, or change their prices, put its product code in the **ProductCode** column. The name and the base price cannot be changed this way.
:::

:::faq "This file has changed since it was previewed."
The file was changed after you loaded it. Press **Choose another file** and load it again.
:::

:::faq My file is very big
One file can have up to 2,000 rows. Split a bigger sheet into smaller files.
:::
