from fastapi import APIRouter
from app.api.v1.endpoints import auth, institutes, branches, users, roles

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(institutes.router, prefix="/institutes", tags=["institutes"])
api_router.include_router(branches.router, prefix="/branches", tags=["branches"])
api_router.include_router(users.router, prefix="/users", tags=["users"])
api_router.include_router(roles.router, tags=["roles-and-permissions"])


@api_router.get("/health", tags=["system"])
def health_check():
    return {"status": "healthy", "service": "study-circle-backend"}
