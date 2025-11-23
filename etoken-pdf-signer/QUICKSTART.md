# Quick Start Guide

## 🚀 Get Started in 30 Seconds

### 1. Run the Signer

```bash
cd etoken-pdf-signer
node index.js
```

That's it! You'll get a signed PDF: `attestation_signed.pdf`

### 2. Verify the Signature

```bash
node verify.js
```

### 3. See More Examples

```bash
node example.js
```

## 📋 What You Need

- ✅ eToken plugged in
- ✅ eToken PIN (default: `@Multicatering2`)
- ✅ eToken driver installed (`eTPKCS11.dll`)

## 🔧 Configuration

Edit `index.js` to change:

```javascript
const PIN = "@Multicatering2";           // Your eToken PIN
const DLL_PATH = "C:/Windows/System32/eTPKCS11.dll";  // Driver path
const CERT_INDEX = 3;                     // Certificate index (0-3)
```

## 📦 Use as a Module

```javascript
const { generateAtPdf } = require('./pdfGenerator');

async function myFunction() {
    const signedPdf = await generateAtPdf();
    require('fs').writeFileSync('my_signed.pdf', signedPdf);
}
```

## ✅ Success Indicators

When it works, you'll see:

```
╔════════════════════════════════════════════════════════╗
║                    SUCCESS!                            ║
╚════════════════════════════════════════════════════════╝

Signed PDF saved to: ...\attestation_signed.pdf
```

## ❌ Common Issues

### "No token found"
- Check if eToken is plugged in
- Verify driver is installed

### "Login failed"
- Check PIN is correct
- Token might be locked

### "No certificate found"
- Try different CERT_INDEX (0, 1, 2, 3)
- Run `node ../index4.js` to see all certificates

## 📖 More Info

See `README.md` for detailed documentation.

## 🎯 What This Does

1. Creates an "Attestation de Travail" PDF
2. Connects to your eToken
3. Signs the PDF with your certificate
4. Saves the signed PDF

The signature is embedded in the PDF and can be verified in Adobe Acrobat Reader.
