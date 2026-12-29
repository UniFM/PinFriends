FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY app/target/pinfriends.jar app.jar
USER 10001
ENTRYPOINT ["java", "-jar", "app.jar"]
