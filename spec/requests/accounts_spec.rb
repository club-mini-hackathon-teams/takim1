require "rails_helper"

RSpec.describe "Accounts", type: :request do
  let(:valid_signup) do
    { name: "Ayşe Kaya", email: "ayse@ug.bilkent.edu.tr", password: "secret123", password_confirmation: "secret123", department: "cs" }
  end

  it "signs a student up and greets them by name on their own home page" do
    post signup_path, params: { user: valid_signup }

    expect(response).to redirect_to(root_path)
    expect(page_for(root_path)).to include("Merhaba, Ayşe Kaya")
  end

  it "explains what is wrong and creates nothing when signup is invalid" do
    expect { post signup_path, params: { user: valid_signup.merge(email: "bad", department: "astrology") } }
      .not_to change(User, :count)

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.body).to include("Email geçersiz")
  end

  it "refuses non-Bilkent email addresses at signup" do
    expect { post signup_path, params: { user: valid_signup.merge(email: "ayse@gmail.com") } }.not_to change(User, :count)
    expect(response.body).to include("Bilkent adresi olmalı")
  end

  it "does not let a student verify or rate themselves through the signup form" do
    post signup_path, params: { user: valid_signup.merge(activated: true, average_rating: 5) }

    expect(User.last).to have_attributes(activated: false, average_rating: 0.0)
  end

  it "logs in with the right password only, and logs out" do
    student = create_user

    post login_path, params: { email: student.email, password: "wrong" }
    expect(response).to have_http_status(:unprocessable_content)
    expect(page_for(root_path)).not_to include("Merhaba")

    log_in(student)
    expect(page_for(root_path)).to include("Merhaba, #{student.name}")

    delete logout_path
    expect(page_for(root_path)).not_to include("Merhaba")
  end

  it "has short addresses for logging in and signing up" do
    expect(get("/login")).to eq(200)
    expect(get("/signup")).to eq(200)
  end

  it "does not announce a successful login" do
    log_in(create_user)

    expect(flash[:notice]).to be_nil
  end

  it "marks the login form so browsers can suggest saved credentials" do
    form = Nokogiri::HTML(page_for(login_path))

    expect(form.at_css("input[name=email]")["autocomplete"]).to eq("username email")
    expect(form.at_css("input[name=password]")["autocomplete"]).to eq("current-password")
  end

  describe "staying logged in" do
    let(:student) { create_user }

    def log_in_remembered
      post login_path, params: { email: student.email, password: BehaviourHelpers::PASSWORD, remember_me: "1" }
    end

    def logged_in?
      page_for(root_path).include?("Merhaba")
    end

    it "keeps the login cookie after the browser closes only when asked to" do
      log_in(student)
      expect(response.headers["Set-Cookie"].to_s[/session_token=[^\n]*/]).not_to match(/expires/i)

      delete logout_path
      log_in_remembered
      expect(response.headers["Set-Cookie"].to_s[/session_token=[^\n]*/]).to match(/expires/i)
      expect(response.headers["Set-Cookie"].to_s[/session_token=[^\n]*/]).to match(/httponly/i)
    end

    it "ends an idle login after 12 hours and a remembered one after 30 days" do
      log_in(student)
      token = cookies[:session_token]
      travel_to(13.hours.from_now) do
        cookies[:session_token] = token
        expect(logged_in?).to be(false)
      end

      log_in_remembered
      token = cookies[:session_token]
      travel_to(29.days.from_now) do
        cookies[:session_token] = token
        expect(logged_in?).to be(true)
      end
      travel_to(31.days.from_now) do
        cookies[:session_token] = token
        expect(logged_in?).to be(false)
      end
    end

    it "changes the token every 20 minutes without logging the student out" do
      log_in(student)
      first_token = cookies[:session_token]

      travel_to(10.minutes.from_now) do
        get root_path
        expect(cookies[:session_token]).to eq(first_token)
      end

      travel_to(21.minutes.from_now) do
        expect(logged_in?).to be(true)
        expect(cookies[:session_token]).not_to eq(first_token)
      end
    end

    it "still accepts the old token for a moment, for requests already on their way" do
      log_in(student)
      old_token = cookies[:session_token]

      travel_to(21.minutes.from_now) do
        get root_path
        cookies[:session_token] = old_token
        expect(logged_in?).to be(true)
      end
    end

    it "treats a replayed old token as theft and ends the session for everyone" do
      log_in(student)
      stolen_token = cookies[:session_token]

      travel_to(21.minutes.from_now) { get root_path }
      current_token = cookies[:session_token]

      travel_to(25.minutes.from_now) do
        cookies[:session_token] = stolen_token
        expect(logged_in?).to be(false)

        cookies[:session_token] = current_token
        expect(logged_in?).to be(false)
      end
    end

    it "makes a copied token useless once the student logs out" do
      log_in_remembered
      copied_token = cookies[:session_token]

      delete logout_path
      expect(cookies[:session_token]).to be_blank

      cookies[:session_token] = copied_token
      expect(logged_in?).to be(false)
    end

    it "rejects forged tokens and never stores a usable token in the database" do
      log_in(student)
      expect(UserSession.pluck(:token_digest)).not_to include(cookies[:session_token])

      cookies[:session_token] = "uydurma-token"
      expect(logged_in?).to be(false)
    end
  end

  it "shows a public profile by name and never reveals the email" do
    student = create_user(department: "law")

    profile = page_for(user_path(student))

    expect(profile).to include(student.name, "LAW")
    expect(profile).not_to include(student.email)
  end

  it "lets a student edit only their own profile" do
    student = create_user
    other = create_user(name: "Başka Biri")
    log_in(student)

    patch profile_path, params: { user: { name: "Yeni Ad", average_rating: 5 } }

    expect(student.reload).to have_attributes(name: "Yeni Ad", average_rating: 0.0)
    expect(other.reload.name).to eq("Başka Biri")
  end
end
