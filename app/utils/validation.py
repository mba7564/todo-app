from datetime import datetime

VALID_PRIORITY = {"low", "medium", "high"}
VALID_STATUS = {"todo", "in-progress", "done"}


def is_iso_date(value: str) -> bool:
    if not value:
        return True
    try:
        datetime.strptime(value, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def validate_task_payload(payload: dict, partial: bool = False):
    errors = {}

    def has(field):
        return field in payload and payload[field] is not None

    if not partial or has("title"):
        title = (payload.get("title") or "").strip()
        if not title:
            errors["title"] = "Title is required"
        elif len(title) > 140:
            errors["title"] = "Title must be <= 140 characters"

    if has("notes") and len(str(payload.get("notes"))) > 2000:
        errors["notes"] = "Notes must be <= 2000 characters"

    if has("due_date") and not is_iso_date(str(payload.get("due_date") or "")):
        errors["due_date"] = "due_date must be YYYY-MM-DD"

    if has("priority") and payload.get("priority") not in VALID_PRIORITY:
        errors["priority"] = f"priority must be one of {sorted(VALID_PRIORITY)}"

    if has("status") and payload.get("status") not in VALID_STATUS:
        errors["status"] = f"status must be one of {sorted(VALID_STATUS)}"

    if has("estimated_time"):
        try:
            estimate = int(payload.get("estimated_time"))
            if estimate < 0 or estimate > 6000:
                errors["estimated_time"] = "estimated_time must be between 0 and 6000 (minutes)"
        except (TypeError, ValueError):
            errors["estimated_time"] = "estimated_time must be an integer"

    if has("tags"):
        tags = payload.get("tags")
        if isinstance(tags, list):
            if len(tags) > 10:
                errors["tags"] = "At most 10 tags allowed"
            elif any(len(str(t).strip()) > 30 for t in tags):
                errors["tags"] = "Each tag must be <= 30 characters"
        elif not isinstance(tags, str):
            errors["tags"] = "tags must be a comma string or array"

    return errors
