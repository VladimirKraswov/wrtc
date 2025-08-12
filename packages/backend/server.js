const WebSocket = require('ws');

// Создаём WebSocket-сервер, который слушает порт 8080 для входящих соединений
const wss = new WebSocket.Server({ port: 8080 });
// Хранилище комнат, где ключ — roomId, а значение — массив подключённых клиентов (WebSocket-соединений)
const rooms = {};

wss.on('connection', (ws) => {
  // Событие, вызываемое при подключении нового клиента
  console.log('Client connected');

  // Обработчик входящих сообщений от клиента
  ws.on('message', (message) => {
    // Парсим JSON-сообщение от клиента
    const data = JSON.parse(message);

    // Если клиент отправил команду 'join', добавляем его в комнату
    if (data.action === 'join') {
      const roomId = data.roomId;
      // Создаём новую комнату, если её нет
      if (!rooms[roomId]) rooms[roomId] = [];
      // Добавляем WebSocket-клиента в массив комнаты
      rooms[roomId].push(ws);
      // Сохраняем roomId в объекте WebSocket для последующего использования
      ws.roomId = roomId;
      console.log(`Joined room ${roomId}`);
    } else {
      // Для всех остальных сообщений (offer, answer, ice) пересылаем их другим клиентам в той же комнате
      const room = rooms[ws.roomId] || [];
      room.forEach(client => {
        // Отправляем сообщение только другим клиентам в комнате, если их соединение активно
        if (client !== ws && client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify(data));
        }
      });
    }
  });

  // Обработчик закрытия соединения
  ws.on('close', () => {
    // Удаляем клиента из комнаты при отключении
    if (ws.roomId && rooms[ws.roomId]) {
      rooms[ws.roomId] = rooms[ws.roomId].filter(client => client !== ws);
    }
  });
});