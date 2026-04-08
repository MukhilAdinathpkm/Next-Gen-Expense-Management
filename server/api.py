from datetime import datetime
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, Response, Query
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
import json
from pathlib import Path
from dotenv import load_dotenv
from bson import ObjectId
from bson.errors import InvalidId

load_dotenv(override=True)

# Import your existing pipelines
from pipeline_runner import run_analysis
from model_loader import load_model
from auth.routes import router as auth_router
from auth.database import connect_db, close_db, get_analysis_collection, get_users_collection
from auth.utils import require_role
from policy_storage import (
    ensure_policy_store,
    get_active_policy_key,
    get_active_policy_path,
    get_policy_path_from_key,
    list_policies,
    save_uploaded_policy,
    set_active_policy,
)
from report_export import ALLOWED_FORMATS, export_report

app = FastAPI(title="Expense Analytics API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register auth routes
app.include_router(auth_router)

model_pipe = None
BASE_DIR = Path(__file__).resolve().parent


async def _get_user_analysis(user_id: str):
    collection = get_analysis_collection()
    return await collection.find_one({"user_id": user_id})


def _build_user_analysis_payload(doc: dict) -> dict:
    return {
        "categorized": doc.get("categorized", {}),
        "report": doc.get("report", ""),
        "policy_key": doc.get("policy_key"),
        "policy_file": doc.get("policy_file"),
        "status": doc.get("status", "completed"),
        "updated_at": doc.get("updated_at"),
    }

@app.on_event("startup")
async def startup_event():
    """Load model on startup"""
    global model_pipe
    await connect_db()
    ensure_policy_store()
    try:
        model_pipe = load_model()
        print("✅ Model loaded successfully")
    except Exception as e:
        print(f"❌ Error loading model: {e}")

@app.on_event("shutdown")
async def shutdown_event():
    await close_db()

@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "message": "Expense Analytics API is running"
    }

@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    current_user: dict = Depends(require_role("employee")),
):
    """
    Upload and process expense file
    """
    try:
        # Validate file
        if not file.filename.endswith('.xlsx'):
            raise HTTPException(
                status_code=400,
                detail="Only .xlsx files are supported"
            )
        
        # Save temporary file
        upload_dir = BASE_DIR / "data" / "uploads"
        upload_dir.mkdir(parents=True, exist_ok=True)
        temp_path = upload_dir / file.filename
        
        with open(temp_path, "wb") as f:
            content = await file.read()
            f.write(content)
        
        # Process with AI pipeline
        user_id = str(current_user["_id"])
        outputs_dir = BASE_DIR / "outputs" / "user_reports"
        outputs_dir.mkdir(parents=True, exist_ok=True)
        categorized_json = outputs_dir / f"categorized_{user_id}.json"
        final_report_path = outputs_dir / f"final_report_{user_id}.txt"

        # Generate report
        final_report = run_analysis(
            temp_path,
            categorized_json_path=str(categorized_json),
            final_report_path=str(final_report_path),
            policy_pdf_path=str(get_active_policy_path()),
            pipe=model_pipe,
        )
        
        # Load categorized data
        with open(categorized_json, "r", encoding="utf-8") as f:
            categorized_data = json.load(f)

        # Store results per user
        collection = get_analysis_collection()
        payload = {
            "user_id": user_id,
            "categorized": categorized_data,
            "report": str(final_report),
            "policy_key": get_active_policy_key(),
            "policy_file": get_active_policy_path().name,
            "status": "completed",
            "updated_at": datetime.utcnow(),
        }
        await collection.update_one(
            {"user_id": user_id},
            {"$set": payload, "$setOnInsert": {"created_at": datetime.utcnow()}},
            upsert=True,
        )

        # Cleanup
        if temp_path.exists():
            temp_path.unlink()
        
        return {
            "status": "success",
            "message": "File processed successfully",
            "data": payload
        }
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error processing file: {str(e)}"
        )

@app.get("/api/results")
async def get_results(current_user: dict = Depends(require_role("employee"))):
    """
    Get analysis results
    """
    user_id = str(current_user["_id"])
    analysis_doc = await _get_user_analysis(user_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="No analysis results available for this user")

    return {
        "status": "success",
        "data": _build_user_analysis_payload(analysis_doc)
    }

@app.get("/api/summary")
async def get_summary(current_user: dict = Depends(require_role("employee"))):
    """
    Get expense summary
    """
    user_id = str(current_user["_id"])
    analysis_doc = await _get_user_analysis(user_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="No results available for this user")
    
    try:
        categorized = analysis_doc.get("categorized", {})
        
        # Calculate summary
        total = 0
        categories = {}
        
        for item in categorized.get("expenses", []):
            amount = item.get("amount", 0)
            category = item.get("category", "Other")
            total += amount
            categories[category] = categories.get(category, 0) + amount
        
        # Get average monthly
        average_monthly = total / 6 if total > 0 else 0
        
        return {
            "status": "success",
            "data": {
                "total_expenses": total,
                "average_monthly": average_monthly,
                "categories": categories,
                "total_transactions": len(categorized.get("expenses", []))
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error generating summary: {str(e)}"
        )

@app.get("/api/categories")
async def get_categories(current_user: dict = Depends(require_role("employee"))):
    """
    Get detailed category breakdown
    """
    user_id = str(current_user["_id"])
    analysis_doc = await _get_user_analysis(user_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="No results available for this user")
    
    try:
        categorized = analysis_doc.get("categorized", {})
        categories = {}
        
        for item in categorized.get("expenses", []):
            category = item.get("category", "Other")
            amount = item.get("amount", 0)
            
            if category not in categories:
                categories[category] = {
                    "total": 0,
                    "items": [],
                    "percentage": 0
                }
            
            categories[category]["total"] += amount
            categories[category]["items"].append(item)
        
        # Calculate percentages
        total = sum(cat["total"] for cat in categories.values())
        for cat in categories.values():
            cat["percentage"] = (cat["total"] / total * 100) if total > 0 else 0
        
        return {
            "status": "success",
            "data": categories
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error getting categories: {str(e)}"
        )

@app.get("/api/report/download")
async def download_report(
    current_user: dict = Depends(require_role("employee")),
    format: str = Query("txt"),
):
    """
    Download the latest generated final report for the current user
    """
    user_id = str(current_user["_id"])
    analysis_doc = await _get_user_analysis(user_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="Final report not found")

    report_text = analysis_doc.get("report", "")
    if not report_text:
        raise HTTPException(status_code=404, detail="Final report not found")

    if format.lower() not in ALLOWED_FORMATS:
        raise HTTPException(status_code=400, detail="Unsupported format. Use txt, pdf, or docx")

    data, media_type, filename = export_report(
        markdown_text=report_text,
        file_format=format,
        base_name=f"expense-analysis-report-{user_id}",
    )

    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )


@app.get("/api/admin/employee-analyses")
async def get_employee_analyses(_admin_user: dict = Depends(require_role("admin"))):
    users_collection = get_users_collection()
    analysis_collection = get_analysis_collection()

    employees_cursor = users_collection.find({"role": "employee"})
    employees = await employees_cursor.to_list(length=10000)
    employee_ids = [str(emp["_id"]) for emp in employees]

    analyses_cursor = analysis_collection.find({"user_id": {"$in": employee_ids}})
    analyses = await analyses_cursor.to_list(length=10000)
    analysis_by_user = {doc["user_id"]: doc for doc in analyses}

    items = []
    for employee in employees:
        employee_id = str(employee["_id"])
        analysis_doc = analysis_by_user.get(employee_id)
        categorized = analysis_doc.get("categorized", {}) if analysis_doc else {}
        tx_count = len(categorized.get("expenses", [])) if isinstance(categorized, dict) else 0
        items.append(
            {
                "employee_id": employee_id,
                "name": employee.get("name", ""),
                "email": employee.get("email", ""),
                "has_analysis": analysis_doc is not None,
                "updated_at": analysis_doc.get("updated_at") if analysis_doc else None,
                "status": analysis_doc.get("status", "not_started") if analysis_doc else "not_started",
                "total_transactions": tx_count,
            }
        )

    items.sort(key=lambda x: (not x["has_analysis"], x["name"].lower()))
    return {"status": "success", "data": items}


@app.get("/api/admin/employee-analyses/{employee_id}")
async def get_employee_analysis(
    employee_id: str,
    _admin_user: dict = Depends(require_role("admin")),
):
    try:
        employee_object_id = ObjectId(employee_id)
    except InvalidId:
        raise HTTPException(status_code=400, detail="Invalid employee id")

    users_collection = get_users_collection()
    employee = await users_collection.find_one({"_id": employee_object_id, "role": "employee"})
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    analysis_doc = await _get_user_analysis(employee_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="No analysis available for this employee")

    return {
        "status": "success",
        "data": {
            "employee": {
                "employee_id": employee_id,
                "name": employee.get("name", ""),
                "email": employee.get("email", ""),
            },
            "analysis": _build_user_analysis_payload(analysis_doc),
        },
    }


@app.get("/api/admin/employee-analyses/{employee_id}/report/download")
async def download_employee_report(
    employee_id: str,
    _admin_user: dict = Depends(require_role("admin")),
    format: str = Query("txt"),
):
    analysis_doc = await _get_user_analysis(employee_id)
    if not analysis_doc:
        raise HTTPException(status_code=404, detail="Final report not found")

    report_text = analysis_doc.get("report", "")
    if not report_text:
        raise HTTPException(status_code=404, detail="Final report not found")

    if format.lower() not in ALLOWED_FORMATS:
        raise HTTPException(status_code=400, detail="Unsupported format. Use txt, pdf, or docx")

    data, media_type, filename = export_report(
        markdown_text=report_text,
        file_format=format,
        base_name=f"employee-{employee_id}-expense-analysis-report",
    )

    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )


@app.get("/api/admin/policies")
async def get_policy_files(_admin_user: dict = Depends(require_role("admin"))):
    return {
        "status": "success",
        "data": {
            "active_policy_key": get_active_policy_key(),
            "items": list_policies(),
        },
    }


@app.post("/api/admin/policies/upload")
async def upload_policy_file(
    file: UploadFile = File(...),
    _admin_user: dict = Depends(require_role("admin")),
):
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported for policy upload")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded policy file is empty")

    policy_key = save_uploaded_policy(filename=filename, content=content)
    set_active_policy(policy_key)

    return {
        "status": "success",
        "message": "Policy uploaded and selected successfully",
        "data": {
            "active_policy_key": policy_key,
            "items": list_policies(),
        },
    }


@app.post("/api/admin/policies/select")
async def select_policy_file(
    payload: dict,
    _admin_user: dict = Depends(require_role("admin")),
):
    policy_key = payload.get("policy_key")
    if not policy_key:
        raise HTTPException(status_code=400, detail="policy_key is required")

    try:
        set_active_policy(policy_key)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Policy file not found")

    return {
        "status": "success",
        "message": "Active policy updated",
        "data": {
            "active_policy_key": policy_key,
            "items": list_policies(),
        },
    }


@app.get("/api/admin/policies/{policy_key}/file")
async def get_policy_file(
    policy_key: str,
    _admin_user: dict = Depends(require_role("admin")),
):
    available_keys = {item["key"] for item in list_policies()}
    if policy_key not in available_keys:
        raise HTTPException(status_code=404, detail="Policy file not found")

    policy_path = get_policy_path_from_key(policy_key)
    if not policy_path.exists():
        raise HTTPException(status_code=404, detail="Policy file not found")

    return FileResponse(
        path=str(policy_path),
        media_type="application/pdf",
        filename=policy_path.name,
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
