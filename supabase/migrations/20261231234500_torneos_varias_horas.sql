-- GitHub da 60 consultas por hora a cada dirección y la de las funciones es compartida: varios intentos seguidos caen en el mismo bloqueo. Se reparten a lo largo del día.
-- Un cuarto de hora después de cada uno se ponen nombre y precio a lo que haya entrado. Con los nombres ya puestos no se escribe nada.
select cron.schedule('grimorio-torneos', '5 3-23/4 * * *', 'select private.kick_events()');
select cron.schedule('grimorio-catalogo', '20 3-23/4 * * *', 'select private.tidy_shelf()');
