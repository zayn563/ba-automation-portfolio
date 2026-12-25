// Input: the existing Prepare Excel Action Rows output.
// Output: one formatted XLSX payload.
// No external modules or package installation required.

const rows = $input.all().map(item => item.json);

const headers = [
  "Deal",
  "Issue",
  "Evidence",
  "Responsible team",
  "Next human action",
  "Status",
  "Record type",
  "Deal ID",
  "Rule ID",
  "Evaluation date",
  "Run ID"
];

// Excel column widths, matching the headers above.
const widths = [26, 24, 34, 24, 42, 12, 16, 18, 32, 18, 10];

if (!rows.length || rows.length > 10000) {
  throw new Error("Expected 1 to 10000 prepared action rows.");
}

const runId = rows[0]["Run ID"];
const evaluationDate = rows[0]["Evaluation date"];

if (
  typeof runId !== "string" ||
  !/^[A-Za-z0-9_-]{1,64}$/.test(runId)
) {
  throw new Error("Missing or invalid source Run ID.");
}

for (const row of rows) {
  if (
    Object.keys(row).length !== headers.length ||
    headers.some(header => typeof row[header] !== "string") ||
    row["Run ID"] !== runId ||
    row["Evaluation date"] !== evaluationDate
  ) {
    throw new Error(
      "Expected the existing 11-column action-row structure " +
      "with matching run/date values."
    );
  }

  for (const header of headers) {
    if (
      row[header].length > 32767 ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(row[header])
    ) {
      throw new Error(
        "A source value exceeds Excel's text limit " +
        "or contains invalid XML controls."
      );
    }
  }
}

const xml = value => String(value).replace(
  /[&<>"']/g,
  character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  }[character])
);

function columnLetters(index) {
  let result = "";

  for (
    let number = index + 1;
    number > 0;
    number = Math.floor((number - 1) / 26)
  ) {
    result =
      String.fromCharCode(65 + (number - 1) % 26) +
      result;
  }

  return result;
}

// Estimate row heights so wrapped text is visible.
function lineCount(value, width) {
  const capacity = Math.max(6, Math.floor(width * 1.15));

  return String(value).split(/\r?\n/).reduce(
    (total, paragraph) => {
      let lines = 1;
      let used = 0;

      const words = paragraph.split(/\s+/).filter(Boolean);

      for (const word of words) {
        const size = Array.from(word).reduce(
          (length, character) => {
            const weight =
              character.codePointAt(0) > 255
                ? 2
                : /[MW@]/.test(character)
                  ? 1.4
                  : 1;

            return length + weight;
          },
          0
        );

        if (size > capacity) {
          if (used) {
            lines++;
            used = 0;
          }

          lines += Math.ceil(size / capacity) - 1;
          used = size % capacity || capacity;
        } else if (used && used + 1 + size > capacity) {
          lines++;
          used = size;
        } else {
          used += (used ? 1 : 0) + size;
        }
      }

      return total + lines;
    },
    0
  );
}

const warnings = [];

function cell(value, rowNumber, column, style) {
  const address = `${columnLetters(column)}${rowNumber}`;

  // Store values as literal text, preserving IDs and source strings.
  return (
    `<c r="${address}" s="${style}" t="inlineStr">` +
    `<is><t xml:space="preserve">${xml(value)}</t></is>` +
    `</c>`
  );
}

const headerRow =
  `<row r="1" ht="18" customHeight="1">` +
  headers.map(
    (header, column) => cell(header, 1, column, 1)
  ).join("") +
  `</row>`;

const bodyRows = rows.map((row, index) => {
  const rowNumber = index + 2;

  const lines = Math.max(
    ...headers.map(
      (header, column) => lineCount(row[header], widths[column])
    )
  );

  const height = Math.min(
    409.5,
    Math.max(14, lines * 14)
  );

  if (lines * 14 > 409.5) {
    warnings.push(
      `Row ${rowNumber}: very long text may need ` +
      `inspection in the formula bar.`
    );
  }

  const style = index % 2 ? 3 : 2;

  return (
    `<row r="${rowNumber}" ht="${height}" customHeight="1">` +
    headers.map(
      (header, column) =>
        cell(row[header], rowNumber, column, style)
    ).join("") +
    `</row>`
  );
}).join("");

const lastRow = rows.length + 1;
const range = `A1:K${lastRow}`;

const ns =
  "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

const relNs =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const declaration =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const worksheet = declaration + `
<worksheet xmlns="${ns}">
  <sheetPr>
    <pageSetUpPr fitToPage="1"/>
  </sheetPr>

  <dimension ref="${range}"/>

  <sheetViews>
    <sheetView
      workbookViewId="0"
      showGridLines="0"
      zoomScale="90"
    >
      <pane
        xSplit="1"
        ySplit="1"
        topLeftCell="B2"
        activePane="bottomRight"
        state="frozen"
      />
      <selection
        pane="bottomRight"
        activeCell="B2"
        sqref="B2"
      />
    </sheetView>
  </sheetViews>

  <sheetFormatPr defaultRowHeight="14"/>

  <cols>
    ${widths.map((width, index) => `
      <col
        min="${index + 1}"
        max="${index + 1}"
        width="${width}"
        customWidth="1"
      />
    `).join("")}
  </cols>

  <sheetData>
    ${headerRow}
    ${bodyRows}
  </sheetData>

  <autoFilter ref="${range}"/>

  <printOptions horizontalCentered="1"/>

  <pageMargins
    left="0.25"
    right="0.25"
    top="0.25"
    bottom="0.25"
    header="0.1"
    footer="0.1"
  />

  <pageSetup
    paperSize="9"
    orientation="landscape"
    fitToWidth="1"
    fitToHeight="0"
  />
</worksheet>`;

const styles = declaration + `
<styleSheet xmlns="${ns}">
  <fonts count="2">
    <font>
      <sz val="10"/>
      <color rgb="FF203448"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
    <font>
      <b/>
      <sz val="10"/>
      <color rgb="FF233B50"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
  </fonts>

  <fills count="4">
    <fill>
      <patternFill patternType="none"/>
    </fill>
    <fill>
      <patternFill patternType="gray125"/>
    </fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FFF2F2F2"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FFF7FAFC"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
  </fills>

  <borders count="2">
    <border>
      <left/><right/><top/><bottom/><diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="thin">
        <color rgb="FFE1E7EC"/>
      </bottom>
      <diagonal/>
    </border>
  </borders>

  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>

  <cellXfs count="4">
    <xf
      numFmtId="0"
      fontId="0"
      fillId="0"
      borderId="0"
      xfId="0"
    />

    <xf
      numFmtId="49"
      fontId="1"
      fillId="2"
      borderId="1"
      xfId="0"
      applyFont="1"
      applyFill="1"
      applyBorder="1"
      applyAlignment="1"
      applyNumberFormat="1"
    >
      <alignment
        horizontal="center"
        vertical="center"
        wrapText="1"
      />
    </xf>

    <xf
      numFmtId="49"
      fontId="0"
      fillId="0"
      borderId="1"
      xfId="0"
      applyFont="1"
      applyBorder="1"
      applyAlignment="1"
      applyNumberFormat="1"
    >
      <alignment
        horizontal="left"
        vertical="center"
        wrapText="1"
      />
    </xf>

    <xf
      numFmtId="49"
      fontId="0"
      fillId="3"
      borderId="1"
      xfId="0"
      applyFont="1"
      applyFill="1"
      applyBorder="1"
      applyAlignment="1"
      applyNumberFormat="1"
    >
      <alignment
        horizontal="left"
        vertical="center"
        wrapText="1"
      />
    </xf>
  </cellXfs>

  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

const workbook = declaration + `
<workbook xmlns="${ns}" xmlns:r="${relNs}">
  <bookViews>
    <workbookView activeTab="0"/>
  </bookViews>

  <sheets>
    <sheet
      name="Action List"
      sheetId="1"
      r:id="rId1"
    />
  </sheets>

  <definedNames>
    <definedName
      name="_xlnm.Print_Titles"
      localSheetId="0"
    >'Action List'!$1:$1</definedName>
  </definedNames>

  <calcPr
    calcMode="autoNoTable"
    fullCalcOnLoad="1"
    iterate="1"
    iterateCount="100"
    iterateDelta="0.001"
  />
</workbook>`;

const types = declaration + `
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default
    Extension="rels"
    ContentType="application/vnd.openxmlformats-package.relationships+xml"
  />
  <Default
    Extension="xml"
    ContentType="application/xml"
  />
  <Override
    PartName="/xl/workbook.xml"
    ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"
  />
  <Override
    PartName="/xl/worksheets/sheet1.xml"
    ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"
  />
  <Override
    PartName="/xl/styles.xml"
    ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"
  />
</Types>`;

const packageRels = declaration + `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="${relNs}/officeDocument"
    Target="xl/workbook.xml"
  />
</Relationships>`;

const workbookRels = declaration + `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="${relNs}/worksheet"
    Target="worksheets/sheet1.xml"
  />
  <Relationship
    Id="rId2"
    Type="${relNs}/styles"
    Target="styles.xml"
  />
</Relationships>`;

// Package the workbook as a standard ZIP using Buffer only.
const crcTable = new Uint32Array(256);

for (let number = 0; number < 256; number++) {
  let value = number;

  for (let bit = 0; bit < 8; bit++) {
    value = value & 1
      ? 0xEDB88320 ^ (value >>> 1)
      : value >>> 1;
  }

  crcTable[number] = value >>> 0;
}

function crc32(data) {
  let value = 0xFFFFFFFF;

  for (const byte of data) {
    value =
      crcTable[(value ^ byte) & 255] ^
      (value >>> 8);
  }

  return (value ^ 0xFFFFFFFF) >>> 0;
}

function zip(files) {
  const localParts = [];
  const centralParts = [];

  let offset = 0;

  for (const [name, text] of files) {
    const nameBytes = Buffer.from(name, "utf8");
    const data = Buffer.from(text, "utf8");
    const checksum = crc32(data);

    const local = Buffer.alloc(30);

    local.writeUInt32LE(0x04034B50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);

    localParts.push(local, nameBytes, data);

    const central = Buffer.alloc(46);

    central.writeUInt32LE(0x02014B50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBytes);

    offset += local.length + nameBytes.length + data.length;
  }

  const directory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);

  end.writeUInt32LE(0x06054B50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([
    ...localParts,
    directory,
    end
  ]);
}

const file = zip([
  ["[Content_Types].xml", types],
  ["_rels/.rels", packageRels],
  ["xl/workbook.xml", workbook],
  ["xl/_rels/workbook.xml.rels", workbookRels],
  ["xl/styles.xml", styles],
  ["xl/worksheets/sheet1.xml", worksheet]
]);

return [{
  json: {
    schema: "CRM_FORMATTED_EXCEL_V1",
    source_run_id: runId,
    excel_file_name: `CRM_Action_List_Run_${runId}.xlsx`,
    xlsx_base64: file.toString("base64"),
    worksheet: "Action List",
    data_rows: rows.length,
    columns: headers.length,
    filter_range: range,
    frozen_header: true,
    frozen_deal_column: true,
    formatting_warnings: warnings
  }
}];