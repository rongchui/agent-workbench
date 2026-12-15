"""路由分组：按"是否公开"组织，受保护分组默认安全。

新增业务接口时：
- 无需登录的（登录、注册、健康检查）挂到 public；
- 其余一律挂到 protected，新接口自动受鉴权保护，忘记写 Depends 也不会裸奔。

注意：protected 上的依赖只做校验，不会把用户对象传给处理函数。
若处理函数需要 user_id，请显式声明 `user: AuthUser = Depends(get_current_user)`；
FastAPI 会在同一请求内缓存依赖结果，不会重复查询 Redis。
"""

from fastapi import APIRouter, Depends

from lips.auth import get_current_user

public = APIRouter()
protected = APIRouter(dependencies=[Depends(get_current_user)])