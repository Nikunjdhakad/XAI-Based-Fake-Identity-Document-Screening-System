"""
VeriLens End-to-End Test Script v2
Tests the full pipeline: Register → Login → Upload → Analyze → Results → Report
"""
import requests
import time
import json
import sys
import os

BASE = "http://localhost:8080/api"
AI_BASE = "http://localhost:8000"
PASS = 0
FAIL = 0
RESULTS = []

def test(name, condition, detail=""):
    global PASS, FAIL
    if condition:
        PASS += 1
        RESULTS.append(("PASS", name, detail))
        print(f"  ✅ PASS: {name}" + (f" — {detail}" if detail else ""))
    else:
        FAIL += 1
        RESULTS.append(("FAIL", name, detail))
        print(f"  ❌ FAIL: {name}" + (f" — {detail}" if detail else ""))

print("=" * 70)
print("VeriLens End-to-End Test Suite v2")
print("=" * 70)
print("(Waiting 5s for rate limit window to reset...)")
time.sleep(5)

# ─── 1. HEALTH CHECKS ────────────────────────────────────────────────
print("\n📋 Phase 1: Health Checks")
try:
    r = requests.get(f"{BASE}/health", timeout=5)
    health = r.json()
    test("Backend health endpoint", r.status_code == 200)
    test("Backend status UP", health.get("status") == "UP")
    test("Database UP", health.get("database") == "UP")
    test("AI Service connection UP", health.get("aiService") == "UP")
except Exception as e:
    test("Backend health", False, str(e))

try:
    r = requests.get(f"{AI_BASE}/internal/health", timeout=5)
    ai = r.json()
    test("AI service health endpoint", r.status_code == 200)
    modules = ai.get("modules", {})
    for mod in ["ocr", "metadata", "identity", "forensics", "face", "aiManipulation"]:
        test(f"AI module '{mod}' available", modules.get(mod) == "AVAILABLE")
except Exception as e:
    test("AI service health", False, str(e))

try:
    r = requests.get("http://localhost:3000", timeout=5)
    test("Frontend accessible", r.status_code == 200)
    test("Frontend serves HTML", "VeriLens" in r.text)
except Exception as e:
    test("Frontend", False, str(e))

# ─── 2. AUTHENTICATION ───────────────────────────────────────────────
print("\n📋 Phase 2: Authentication")
ts = str(int(time.time()))
username = f"e2e_tester_{ts}"
email = f"e2e_{ts}@verilens.test"
password = "SecureP@ss123!"

# Register
r = requests.post(f"{BASE}/auth/register", json={
    "username": username,
    "email": email,
    "password": password,
    "fullName": "E2E Test User"
})
test("User registration", r.status_code in [200, 201], f"Status {r.status_code}")
reg_data = r.json() if r.status_code in [200, 201] else {}
if reg_data:
    test("Registration returns user ID", reg_data.get("id") is not None)
    test("Registration returns username", reg_data.get("username") == username)

# Duplicate registration
r2 = requests.post(f"{BASE}/auth/register", json={
    "username": username, "email": email,
    "password": password, "fullName": "Duplicate User"
})
test("Duplicate registration rejected", r2.status_code in [400, 409], f"Status {r2.status_code}")

# Login
r = requests.post(f"{BASE}/auth/login", json={
    "username": username, "password": password
})
test("User login", r.status_code == 200, f"Status {r.status_code}")
token = None
if r.status_code == 200:
    login_data = r.json()
    token = login_data.get("token")
    test("Login returns JWT token", token is not None and len(token) > 20)

# Wrong password
r = requests.post(f"{BASE}/auth/login", json={
    "username": username, "password": "WrongPassword!"
})
test("Wrong password rejected", r.status_code in [401, 403], f"Status {r.status_code}")

# ─── 3. AUTHORIZATION ────────────────────────────────────────────────
print("\n📋 Phase 3: Authorization")
r = requests.get(f"{BASE}/documents")
test("Unauthenticated access blocked", r.status_code in [401, 403], f"Status {r.status_code}")

r = requests.get(f"{BASE}/documents", headers={"Authorization": "Bearer invalid.token.here"})
test("Invalid JWT rejected", r.status_code in [401, 403], f"Status {r.status_code}")

auth = {"Authorization": f"Bearer {token}"} if token else {}

# ─── 4. DOCUMENT UPLOAD ──────────────────────────────────────────────
print("\n📋 Phase 4: Document Upload")
img_path = "e:/MAJOR/major/tests/test_id_card.jpg"

doc_id = None
with open(img_path, "rb") as f:
    r = requests.post(
        f"{BASE}/documents",
        files={"file": ("test_id_card.jpg", f, "image/jpeg")},
        data={"documentType": "NATIONAL_ID"},
        headers=auth
    )
test("Document upload", r.status_code in [200, 201],
     f"Status {r.status_code}" + (f" — {r.text[:200]}" if r.status_code >= 400 else ""))
if r.status_code in [200, 201]:
    doc_data = r.json()
    doc_id = doc_data.get("id")
    test("Upload returns document ID", doc_id is not None)
    test("Original filename stored", doc_data.get("filename") == "test_id_card.jpg")
    test("Status is UPLOADED/PENDING", doc_data.get("status") in ["UPLOADED", "PENDING", "PROCESSING"])
    print(f"       Document ID: {doc_id}")

# Upload invalid file type (txt)
r = requests.post(
    f"{BASE}/documents",
    files={"file": ("test.txt", b"just some text", "text/plain")},
    data={"documentType": "NATIONAL_ID"},
    headers=auth
)
test("Invalid file type rejected", r.status_code in [400, 415], f"Status {r.status_code}")

# ─── 5. ANALYSIS ─────────────────────────────────────────────────────
print("\n📋 Phase 5: Document Analysis")
if doc_id:
    # Start analysis: POST /api/documents/{id}/analysis
    r = requests.post(f"{BASE}/documents/{doc_id}/analysis", headers=auth, json={})
    test("Start analysis", r.status_code in [200, 202], f"Status {r.status_code}")
    if r.status_code in [200, 202]:
        analysis_data = r.json()
        job_id = analysis_data.get("jobId")
        test("Analysis returns job ID", job_id is not None)
        print(f"       Job ID: {job_id}")

    # Poll for completion (max 120 seconds)
    print("       ⏳ Waiting for analysis to complete...")
    max_wait = 120
    poll_interval = 4
    elapsed = 0
    final_status = None
    while elapsed < max_wait:
        time.sleep(poll_interval)
        elapsed += poll_interval
        # Check document status
        r = requests.get(f"{BASE}/documents/{doc_id}", headers=auth)
        if r.status_code == 200:
            doc = r.json()
            status = doc.get("status", "UNKNOWN")
            if status in ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "ERROR"]:
                final_status = status
                break
            sys.stdout.write(f"\r       ⏳ Status: {status} ({elapsed}s)")
            sys.stdout.flush()
        # Also check analysis status endpoint
        r2 = requests.get(f"{BASE}/documents/{doc_id}/analysis/status", headers=auth)
        if r2.status_code == 200:
            as_data = r2.json()
            as_status = as_data.get("status", "UNKNOWN")
            if as_status in ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "ERROR"]:
                final_status = as_status
                break

    print()
    # PARTIALLY_COMPLETED is valid — some modules may return N/A or fail on test images
    test("Analysis completed", final_status in ["COMPLETED", "PARTIALLY_COMPLETED"],
         f"Status: {final_status}, Time: {elapsed}s")

    # ─── 6. RESULTS ──────────────────────────────────────────────────
    print("\n📋 Phase 6: Analysis Results")
    if final_status in ["COMPLETED", "PARTIALLY_COMPLETED"]:
        # OCR
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/ocr", headers=auth)
        test("OCR result endpoint", r.status_code == 200, f"Status {r.status_code}")
        if r.status_code == 200:
            ocr = r.json()
            extracted = ocr.get("extractedText") or ocr.get("rawText") or ""
            test("OCR extracted text", len(extracted) > 0, f"Length: {len(extracted)} chars")
            confidence = ocr.get("confidence") or ocr.get("overallConfidence")
            test("OCR confidence score", confidence is not None, f"Confidence: {confidence}")
            print(f"       OCR text preview: {extracted[:100]}...")

        # Metadata
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/metadata", headers=auth)
        test("Metadata result endpoint", r.status_code == 200, f"Status {r.status_code}")

        # Identity
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/identity", headers=auth)
        test("Identity result endpoint", r.status_code == 200, f"Status {r.status_code}")

        # Forensics
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/forensics", headers=auth)
        test("Forensics result endpoint", r.status_code == 200, f"Status {r.status_code}")

        # Face verification
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/face", headers=auth)
        test("Face result endpoint", r.status_code == 200, f"Status {r.status_code}")

        # AI Manipulation
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/ai-manipulation", headers=auth)
        test("AI manipulation result endpoint", r.status_code == 200, f"Status {r.status_code}")

        # Risk Assessment
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/risk", headers=auth)
        test("Risk assessment endpoint", r.status_code == 200, f"Status {r.status_code}")
        if r.status_code == 200:
            risk = r.json()
            score = risk.get("score")
            level = risk.get("level")
            test("Risk score is numeric", score is not None and isinstance(score, (int, float)))
            test("Risk level assigned", level is not None and level in ["LOW", "MEDIUM", "HIGH", "CRITICAL"])
            print(f"       Risk Score: {score}, Level: {level}")
            explanations = risk.get("explanationJson") or risk.get("explanations") or "[]"
            test("Risk explanations exist", len(str(explanations)) > 2)

    # ─── 7. REPORT DOWNLOAD ──────────────────────────────────────────
    print("\n📋 Phase 7: Report Download")
    if final_status in ["COMPLETED", "PARTIALLY_COMPLETED"]:
        # Report metadata
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/report", headers=auth)
        test("Report metadata endpoint", r.status_code == 200, f"Status {r.status_code}")

        # PDF download
        r = requests.get(f"{BASE}/documents/{doc_id}/analysis/report/download", headers=auth)
        test("Report PDF download", r.status_code == 200, f"Status {r.status_code}")
        if r.status_code == 200:
            ct = r.headers.get("Content-Type", "")
            test("Report is PDF", "pdf" in ct.lower(), f"Content-Type: {ct}")
            test("Report has content", len(r.content) > 1000, f"Size: {len(r.content)} bytes")
            # Save report
            report_path = "e:/MAJOR/major/tests/test_report.pdf"
            with open(report_path, "wb") as f:
                f.write(r.content)
            print(f"       Report saved: {report_path} ({len(r.content)} bytes)")

# ─── 8. DOCUMENT LIST ────────────────────────────────────────────────
print("\n📋 Phase 8: Document Management")
r = requests.get(f"{BASE}/documents", headers=auth)
test("List documents endpoint", r.status_code == 200, f"Status {r.status_code}")
if r.status_code == 200:
    docs = r.json()
    if isinstance(docs, dict) and "content" in docs:
        doc_list = docs["content"]
    elif isinstance(docs, list):
        doc_list = docs
    else:
        doc_list = []
    test("Documents list not empty", len(doc_list) > 0, f"Count: {len(doc_list)}")

# ─── 9. SECURITY HEADERS ─────────────────────────────────────────────
print("\n📋 Phase 9: Security Headers")
r = requests.get(f"{BASE}/health")
h = r.headers
test("X-Content-Type-Options: nosniff", h.get("X-Content-Type-Options") == "nosniff")
test("X-Frame-Options: DENY", h.get("X-Frame-Options") == "DENY")
test("HSTS header present", "max-age" in h.get("Strict-Transport-Security", ""))
test("Content-Security-Policy set", h.get("Content-Security-Policy") is not None)
test("Referrer-Policy set", h.get("Referrer-Policy") is not None)
test("Permissions-Policy set", h.get("Permissions-Policy") is not None)
test("Rate limit header present", h.get("X-RateLimit-Limit") is not None)

# ─── 10. AI SERVICE DIRECT TESTS ─────────────────────────────────────
print("\n📋 Phase 10: AI Service Direct Tests")
# Health check already done, but test the analyze endpoint directly
try:
    with open(img_path, "rb") as f:
        r = requests.post(
            f"{AI_BASE}/internal/analyze",
            files={"file": ("test_id_card.jpg", f, "image/jpeg")},
            data={"document_id": "test-direct-00000"},
            timeout=60
        )
    test("AI service /internal/analyze endpoint", r.status_code == 200, f"Status {r.status_code}")
    if r.status_code == 200:
        ai_result = r.json()
        for key in ["ocr", "metadata", "identity", "forensics", "face", "ai_manipulation"]:
            test(f"AI result has '{key}' module", key in ai_result, 
                 f"Present" if key in ai_result else "Missing")
except Exception as e:
    test("AI service direct test", False, str(e))

# ─── SUMMARY ─────────────────────────────────────────────────────────
print("\n" + "=" * 70)
total = PASS + FAIL
pct = (PASS / total * 100) if total > 0 else 0
print(f"TEST SUMMARY: {PASS} passed, {FAIL} failed, {total} total ({pct:.0f}%)")
print("=" * 70)
if FAIL > 0:
    print("\nFailed tests:")
    for status, name, detail in RESULTS:
        if status == "FAIL":
            print(f"  ❌ {name}: {detail}")
else:
    print("\n🎉 ALL TESTS PASSED!")
print()
sys.exit(0 if FAIL == 0 else 1)
