from fastapi import APIRouter

from app.api.v1 import (
    dietary_profile,
    foods,
    health,
    items,
    me,
    products,
    recipes,
    spoilage,
    user_settings,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(me.router)
api_router.include_router(dietary_profile.router)
api_router.include_router(user_settings.router)
api_router.include_router(items.router)
api_router.include_router(products.router)
api_router.include_router(spoilage.router)
api_router.include_router(foods.router)
api_router.include_router(recipes.router)
