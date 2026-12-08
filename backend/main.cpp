#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <mutex>
#include <regex>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

// Range sum segment tree supporting range assignment and range addition.
class LazySegmentTree {
    int n = 0;
    std::vector<long long> sum, add;
    std::vector<long long> setValue;
    std::vector<bool> hasSet;

    void build(int p, int l, int r, const std::vector<long long>& a) {
        if (l == r) { sum[p] = a[l]; return; }
        int m = (l + r) / 2;
        build(p * 2, l, m, a); build(p * 2 + 1, m + 1, r, a);
        sum[p] = sum[p * 2] + sum[p * 2 + 1];
    }
    void applySet(int p, int l, int r, long long value) {
        sum[p] = value * (r - l + 1LL);
        setValue[p] = value; hasSet[p] = true; add[p] = 0;
    }
    void applyAdd(int p, int l, int r, long long value) {
        sum[p] += value * (r - l + 1LL);
        if (hasSet[p]) setValue[p] += value;
        else add[p] += value;
    }
    void push(int p, int l, int r) {
        if (l == r) return;
        int m = (l + r) / 2;
        if (hasSet[p]) {
            applySet(p * 2, l, m, setValue[p]);
            applySet(p * 2 + 1, m + 1, r, setValue[p]);
            hasSet[p] = false;
        }
        if (add[p]) {
            applyAdd(p * 2, l, m, add[p]);
            applyAdd(p * 2 + 1, m + 1, r, add[p]);
            add[p] = 0;
        }
    }
    void update(int p, int l, int r, int ql, int qr, long long value, bool assign) {
        if (ql <= l && r <= qr) {
            if (assign) applySet(p, l, r, value); else applyAdd(p, l, r, value);
            return;
        }
        push(p, l, r);
        int m = (l + r) / 2;
        if (ql <= m) update(p * 2, l, m, ql, qr, value, assign);
        if (qr > m) update(p * 2 + 1, m + 1, r, ql, qr, value, assign);
        sum[p] = sum[p * 2] + sum[p * 2 + 1];
    }
    long long query(int p, int l, int r, int ql, int qr) {
        if (ql <= l && r <= qr) return sum[p];
        push(p, l, r);
        int m = (l + r) / 2;
        long long result = 0;
        if (ql <= m) result += query(p * 2, l, m, ql, qr);
        if (qr > m) result += query(p * 2 + 1, m + 1, r, ql, qr);
        return result;
    }
    void materialize(int p, int l, int r, std::vector<long long>& out) {
        if (l == r) { out[l] = sum[p]; return; }
        push(p, l, r);
        int m = (l + r) / 2;
        materialize(p * 2, l, m, out); materialize(p * 2 + 1, m + 1, r, out);
    }
public:
    void initialize(const std::vector<long long>& values) {
        if (values.empty()) throw std::runtime_error("Enter at least one daily value.");
        n = static_cast<int>(values.size());
        sum.assign(4 * n + 8, 0); add.assign(4 * n + 8, 0);
        setValue.assign(4 * n + 8, 0); hasSet.assign(4 * n + 8, false);
        build(1, 0, n - 1, values);
    }
    int size() const { return n; }
    void update(int left, int right, long long value, bool assign) {
        if (left < 0 || right >= n || left > right) throw std::runtime_error("Day range is outside the initialized data.");
        update(1, 0, n - 1, left, right, value, assign);
    }
    long long query(int left, int right) {
        if (left < 0 || right >= n || left > right) throw std::runtime_error("Day range is outside the initialized data.");
        return query(1, 0, n - 1, left, right);
    }
    std::vector<long long> values() {
        std::vector<long long> out(n);
        if (n) materialize(1, 0, n - 1, out);
        return out;
    }
};

static std::string jsonArray(const std::vector<long long>& values) {
    std::ostringstream out; out << '[';
    for (size_t i = 0; i < values.size(); ++i) { if (i) out << ','; out << values[i]; }
    return out.str() + ']';
}
static std::string field(const std::string& body, const std::string& name) {
    std::regex re("\\\"" + name + "\\\"\\s*:\\s*\\\"?(-?[0-9]+)\\\"?");
    std::smatch m;
    if (!std::regex_search(body, m, re)) throw std::runtime_error("Missing or invalid field: " + name);
    return m[1].str();
}
static std::string stringField(const std::string& body, const std::string& name) {
    std::regex re("\\\"" + name + "\\\"\\s*:\\s*\\\"([^\\\"]*)\\\"");
    std::smatch m;
    if (!std::regex_search(body, m, re)) throw std::runtime_error("Missing or invalid field: " + name);
    return m[1].str();
}
static std::vector<long long> arrayField(const std::string& body, const std::string& name) {
    std::regex re("\\\"" + name + "\\\"\\s*:\\s*\\[([^\\]]*)\\]");
    std::smatch m;
    if (!std::regex_search(body, m, re)) throw std::runtime_error("Missing or invalid field: " + name);
    std::vector<long long> result;
    std::stringstream ss(m[1].str()); std::string item;
    while (std::getline(ss, item, ',')) {
        if (item.find_first_not_of(" \t\r\n") == std::string::npos) continue;
        size_t used = 0; long long value = std::stoll(item, &used);
        if (item.find_first_not_of(" \t\r\n", used) != std::string::npos) throw std::runtime_error("Daily values must be integers.");
        result.push_back(value);
    }
    return result;
}
static std::string response(int status, const std::string& body) {
    std::string label = status == 200 ? "OK" : (status == 400 ? "Bad Request" : "Not Found");
    return "HTTP/1.1 " + std::to_string(status) + " " + label + "\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\nContent-Length: " + std::to_string(body.size()) + "\r\n\r\n" + body;
}
static std::mutex stateMutex;
static LazySegmentTree tree;
static std::string handle(const std::string& method, const std::string& path, const std::string& body) {
    if (method == "OPTIONS") return response(200, "{}");
    std::lock_guard<std::mutex> lock(stateMutex);
    try {
        if (path == "/api/initialize" && method == "POST") {
            tree.initialize(arrayField(body, "values"));
        } else if ((path == "/api/update" || path == "/api/query") && method == "POST") {
            if (!tree.size()) throw std::runtime_error("Initialize daily consumption data first.");
            int left = std::stoi(field(body, "start")) - 1;
            int right = std::stoi(field(body, "end")) - 1;
            if (path == "/api/query") {
                long long total = tree.query(left, right);
                return response(200, "{\"total\":" + std::to_string(total) + ",\"size\":" + std::to_string(tree.size()) + "}");
            }
            std::string operation = stringField(body, "operation");
            long long value = std::stoll(field(body, "value"));
            if (operation != "increment" && operation != "assign") throw std::runtime_error("Operation must be increment or assign.");
            tree.update(left, right, value, operation == "assign");
            return response(200, "{\"total\":" + std::to_string(tree.query(0, tree.size() - 1)) + ",\"size\":" + std::to_string(tree.size()) + "}");
        } else if (path != "/api/state" || method != "GET") {
            return response(404, "{\"error\":\"Route not found.\"}");
        }
        if (!tree.size()) return response(200, "{\"values\":[],\"total\":0,\"size\":0}");
        return response(200, "{\"values\":" + jsonArray(tree.values()) + ",\"total\":" + std::to_string(tree.query(0, tree.size() - 1)) + ",\"size\":" + std::to_string(tree.size()) + "}");
    } catch (const std::exception& e) {
        std::string message = e.what();
        std::string escaped;
        for (char c : message) { if (c == '"' || c == '\\') escaped += '\\'; if (c != '\n' && c != '\r') escaped += c; }
        return response(400, "{\"error\":\"" + escaped + "\"}");
    }
}

int main(int argc, char** argv) {
    int port = argc > 1 ? std::atoi(argv[1]) : 8080;
    int server = socket(AF_INET, SOCK_STREAM, 0);
    if (server < 0) { std::cerr << "Could not create server socket\n"; return 1; }
    int yes = 1; setsockopt(server, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));
    sockaddr_in address{}; address.sin_family = AF_INET; address.sin_addr.s_addr = INADDR_ANY; address.sin_port = htons(port);
    if (bind(server, reinterpret_cast<sockaddr*>(&address), sizeof(address)) < 0 || listen(server, 16) < 0) {
        std::cerr << "Could not listen on port " << port << "\n"; close(server); return 1;
    }
    std::cout << "Electricity billing API listening on http://localhost:" << port << std::endl;
    while (true) {
        int client = accept(server, nullptr, nullptr); if (client < 0) continue;
        std::string request; char buffer[4096]; ssize_t count;
        while ((count = recv(client, buffer, sizeof(buffer), 0)) > 0) {
            request.append(buffer, static_cast<size_t>(count));
            size_t headerEnd = request.find("\r\n\r\n");
            if (headerEnd != std::string::npos) {
                size_t contentLength = 0;
                std::smatch m; std::string headers = request.substr(0, headerEnd);
                if (std::regex_search(headers, m, std::regex("Content-Length:\\s*([0-9]+)", std::regex::icase))) contentLength = std::stoul(m[1]);
                if (request.size() >= headerEnd + 4 + contentLength) break;
            }
        }
        std::string reply;
        try {
            size_t headerEnd = request.find("\r\n\r\n");
            if (headerEnd == std::string::npos) throw std::runtime_error("Malformed HTTP request.");
            std::istringstream first(request.substr(0, request.find("\r\n")));
            std::string method, path, version; first >> method >> path >> version;
            reply = handle(method, path, request.substr(headerEnd + 4));
        } catch (...) { reply = response(400, "{\"error\":\"Malformed HTTP request.\"}"); }
        size_t sent = 0; while (sent < reply.size()) { ssize_t n = send(client, reply.data() + sent, reply.size() - sent, 0); if (n <= 0) break; sent += static_cast<size_t>(n); }
        close(client);
    }
    close(server); return 0;
}
