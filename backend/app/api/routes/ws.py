from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.queue_service import queue_ws_manager

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/queue")
async def queue_websocket(websocket: WebSocket) -> None:
    await queue_ws_manager.connect(websocket)
    try:
        await websocket.send_json({"event": "connected", "channel": "opd_live_queue"})
        while True:
            # Keep socket alive; respond to ping messages from client
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        queue_ws_manager.disconnect(websocket)
    except Exception:
        queue_ws_manager.disconnect(websocket)
